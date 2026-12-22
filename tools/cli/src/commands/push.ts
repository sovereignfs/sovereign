import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, positionals } from '../args.js';
import type { Context } from '../context.js';
import { Failed, Refused } from '../errors.js';
import { SecretsFile, isCiphertext } from '../secrets/store.js';
import { appEnvProblems, manifestOf } from '../suite/apps.js';
import { containerApps, containerRepositoryProblems } from '../suite/container.js';
import {
  KNOWN_DIRECTORIES,
  KNOWN_FILES,
  SuiteFile,
  isFilesPath,
  isKnownPath,
  readLock,
  writeLock,
} from '../suite/files.js';
import { lockProblems, refreshedLock } from '../suite/lock.js';
import type { Problem } from '../suite/schema.js';
import { isHosted, type Lock, type Suite } from '../suite/types.js';

const list = (problems: Problem[]) => problems.map((p) => `  ${p.at}: ${p.message}`).join('\n');

async function git(ctx: Context, args: string[]) {
  const done = await ctx.exec('git', args, { cwd: ctx.root });
  return done;
}

/**
 * What is wrong with `files/` as git sees it (operator-cli §2.1): a name the server would refuse, or a file `suite.yml` mounts that git
 * ignores, so that no commit would hold it.
 */
async function filesFolderProblems(ctx: Context, suite: Suite): Promise<Problem[]> {
  const mounted = containerApps(suite).flatMap(([name, app]) =>
    Object.values(app.services).flatMap(({ files }) =>
      Object.values(files ?? {}).map((source) => `files/${name}/${source}`),
    ),
  );
  if (!existsSync(path.join(ctx.root, 'files'))) return [];
  // What `git add` would take: what is tracked, and what is new and not ignored. Outside a repository there is nothing to ask.
  const listed = await git(ctx, [
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
    '--',
    'files',
  ]);
  if (listed.code !== 0) return [];
  const taken = listed.stdout.split('\0').filter(Boolean);
  const problems: Problem[] = taken
    .filter((file) => existsSync(path.join(ctx.root, file)) && !isFilesPath(file))
    .map((file) => ({
      at: file,
      message:
        'is not a name a file here may have: files/<app>/, then letters, digits, ., _ and -, in folders of the same',
    }));
  for (const file of new Set(mounted)) {
    if (existsSync(path.join(ctx.root, file)) && !taken.includes(file))
      problems.push({ at: file, message: 'is ignored by git, so no commit would hold it' });
  }
  return problems;
}

/** What `checkRepository` found that `sv push` writes again: the lock that `suite.yml` now asks for, and how the one held differs. */
export type LockRefresh = { lock: Lock; changes: Problem[] };

/**
 * What `sv push` checks before it stages anything (operator-cli §4.5): the files meet their schemas, `suite.lock` matches
 * `suite.yml`, every app's manifest is good and its `env` is allowed, every secret is age ciphertext, and nothing that looks like a
 * secret is in the open. It is a guard and not a guarantee, and says so.
 *
 * With `refresh`, a `suite.lock` that is valid but does not match `suite.yml` is not a problem: the lock it would be is resolved
 * (what did not change keeps its digest) and returned, for the caller to write once every check has passed. A lock that is not
 * valid is never refreshed. Without it, such a lock is a problem, which is what `sv deploy` wants, since it sends what is committed.
 */
export async function checkRepository(
  ctx: Context,
  options: { refresh?: boolean } = {},
): Promise<LockRefresh | undefined> {
  const file = await SuiteFile.load(ctx.root);
  const suite = file.value;
  let lock = await readLock(ctx.root);
  if (!lock) {
    throw new Refused(
      'There is no suite.lock.',
      'sv setup writes one, and every sv command that changes what runs refreshes it.',
    );
  }
  let refresh: LockRefresh | undefined;
  const stale = lockProblems(suite, lock);
  if (options.refresh && stale.length > 0) {
    refresh = {
      lock: await refreshedLock(suite, lock, (ref) => ctx.registry.digest(ref)),
      changes: stale,
    };
    lock = refresh.lock;
  }
  const problems: Problem[] = lockProblems(suite, lock);
  for (const [name, app] of Object.entries(suite.apps ?? {})) {
    if (!isHosted(app)) continue;
    try {
      const manifest = await manifestOf(ctx, suite, lock, name);
      problems.push(...appEnvProblems(name, app, manifest));
    } catch (error) {
      if (error instanceof Refused) problems.push({ at: `apps.${name}`, message: error.message });
      else throw error;
    }
  }
  const secrets = (await SecretsFile.load(ctx.root)).value;
  for (const [who, names] of Object.entries(secrets)) {
    if (who !== 'core' && !(suite.apps && who in suite.apps) && !suite.purge?.includes(who)) {
      problems.push({
        at: `secrets.age.yml.${who}`,
        message: 'belongs to something that is not core or an app in suite.yml',
      });
    }
    for (const [name, value] of Object.entries(names)) {
      if (!isCiphertext(value)) {
        problems.push({
          at: `secrets.age.yml.${who}.${name}`,
          message: 'is not age ciphertext; set it again with sv secret set',
        });
      }
    }
  }
  problems.push(...containerRepositoryProblems(ctx.root, suite, secrets));
  problems.push(...(await filesFolderProblems(ctx, suite)));
  if (problems.length > 0) {
    const lockOnly = problems.every((problem) => stale.some((one) => one.at === problem.at));
    throw new Refused(
      `The repository does not pass its checks:\n${list(problems)}`,
      lockOnly
        ? 'suite.yml changed what runs and suite.lock was not written again. Run sv push: it refreshes the lock, checks, commits and pushes.'
        : 'Fix these and run sv push again. These checks are a guard and not a guarantee: they catch common mistakes, not every one.',
    );
  }
  return refresh;
}

/** The paths git has staged, so none outside the known files is committed by this command. */
async function staged(ctx: Context): Promise<string[]> {
  const done = await git(ctx, ['diff', '--cached', '--name-only', '-z']);
  if (done.code !== 0) throw new Failed(`git could not list what is staged: ${done.stderr.trim()}`);
  return done.stdout.split('\0').filter(Boolean);
}

/** `sv push` (operator-cli §4.4, §4.5): checks, stages only the known files, commits, and pushes. It does not reach the server. */
export async function push(ctx: Context, argv: string[]): Promise<void> {
  // `-m` is accepted as git writes it.
  const args = parseArgs(
    argv.map((word) => (word === '-m' ? '--message' : word)),
    { message: 'value' },
  );
  positionals(args, 0, 'sv push [-m MESSAGE]');
  const message = args.values.get('message') ?? 'Update the instance';

  const inside = await git(ctx, ['rev-parse', '--is-inside-work-tree']);
  if (inside.code !== 0)
    throw new Refused(
      'This folder is not a git repository.',
      'Run git init here, or make the instance with npm create @sovereignfs.',
    );
  const remote = await git(ctx, ['remote']);
  if (remote.code !== 0 || remote.stdout.trim() === '') {
    throw new Refused('The repository has no remote to push to.', 'git remote add origin <url>');
  }

  const refresh = await checkRepository(ctx, { refresh: true });
  if (refresh) {
    await writeLock(ctx.root, refresh.lock);
    ctx.io.err(`Refreshed suite.lock for what suite.yml now says:\n${list(refresh.changes)}`);
  }

  const already = (await staged(ctx)).filter((path_) => !isKnownPath(path_));
  if (already.length > 0) {
    throw new Refused(
      `These are already staged, and are not files of the instance repository:\n${already.map((f) => `  ${f}`).join('\n')}`,
      'Unstage them with git restore --staged, or commit them yourself. sv push stages only its own files.',
    );
  }

  const present: string[] = KNOWN_FILES.filter((known) => existsSync(path.join(ctx.root, known)));
  for (const dir of KNOWN_DIRECTORIES) {
    if (!existsSync(path.join(ctx.root, dir))) continue;
    // Many people ignore an agent's folder everywhere, and git add fails on an ignored path: such skills stay on this machine.
    if (
      dir.endsWith('/skills/') &&
      (await git(ctx, ['check-ignore', '-q', '--', dir])).code === 0
    ) {
      ctx.io.err(`${dir} is ignored by git, so it is not committed.`);
      continue;
    }
    present.push(dir);
  }
  const added = await git(ctx, ['add', '--', ...present]);
  if (added.code !== 0) throw new Failed(`git add failed: ${added.stderr.trim()}`);

  const changes = await git(ctx, ['diff', '--cached', '--quiet']);
  if (changes.code === 1) {
    const committed = await git(ctx, ['commit', '-m', message]);
    if (committed.code !== 0)
      throw new Failed(`git commit failed: ${(committed.stderr || committed.stdout).trim()}`);
    ctx.io.err(`Committed ${present.length > 0 ? 'the changed files' : 'the changes'}: ${message}`);
  } else {
    ctx.io.err('Nothing new to commit.');
  }

  // A branch that has never been pushed has nowhere to go until it is told: the first push sets it.
  const upstream = await git(ctx, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  const pushed = await git(
    ctx,
    upstream.code === 0
      ? ['push']
      : ['push', '--set-upstream', remote.stdout.trim().split('\n')[0] as string, 'HEAD'],
  );
  if (pushed.code !== 0) {
    throw new Failed(
      `git push failed: ${pushed.stderr.trim()}`,
      'Fix what git says, then run sv push again.',
    );
  }
  const head = (await git(ctx, ['rev-parse', '--short', 'HEAD'])).stdout.trim();
  ctx.io.err(`Pushed ${head}. sv deploy puts it on the server.`);
}
