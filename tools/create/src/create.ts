import { chmod, mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parsePackageManager, type PackageManager } from './package-manager.js';
import {
  agentsGuide,
  CLAUDE_GUIDE,
  GITIGNORE,
  LAUNCHER,
  packageJson,
  readme,
} from './templates.js';

/** Why the command stopped, and what to do. Nothing was written when it is `refused`. */
export class CreateError extends Error {
  override name = 'CreateError';

  constructor(
    message: string,
    readonly exitCode: 1 | 2,
    readonly hint?: string,
  ) {
    super(message);
  }
}

export type Exec = (
  command: string,
  args: readonly string[],
  options: { cwd: string },
) => Promise<{ code: number; stdout: string; stderr: string }>;

export type CreateIo = {
  err(line: string): void;
  readonly interactive: boolean;
  ask(question: string): Promise<string>;
};

export type Request = {
  /** What to make: the word, or the flag that stands for it. Absent means ask. */
  kind: 'instance' | 'app' | undefined;
  dir: string | undefined;
  remote: string | undefined;
  /** The port an app listens on, everywhere it is written (§2.2). Absent means the default, or ask. */
  port: number | undefined;
  /** An app whose notes are encrypted in the browser (`--encryption`, operator-cli §2.2). */
  encryption: boolean;
  /** An app that asks to show its own sign-in page for core's accounts (`--direct-sign-in`, operator-cli §2.2). */
  directSignIn: boolean;
  /** The package manager an app is made with (`--package-manager`, operator-cli §2.2). Absent means the default, or ask. */
  packageManager: PackageManager | undefined;
};

/**
 * The port a new app is made with when none is given: clear of core's (3000) and the first-party apps' (Fjord 3001, Tusk 3002), so an app
 * made from the template runs beside them on a developer's machine.
 */
export const DEFAULT_APP_PORT = 3100;

/** A port a new app may listen on: a whole number a process that is not root can bind (the image does not run as root). */
export function parsePort(value: string): number {
  const port = /^[0-9]+$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new CreateError(
      `${value || '(nothing)'} is not a port an app can listen on.`,
      2,
      'Use a whole number from 1024 to 65535: the image does not run as root, so it cannot bind a lower one.',
    );
  }
  return port;
}

/**
 * Reads what `npm create @sovereignfs` was given: a word saying what to make and a directory, or the flag in its place, which npm
 * may have kept for itself and left in `npm_config_instance` / `npm_config_app` (operator-cli §2).
 */
export function readRequest(argv: readonly string[], env: NodeJS.ProcessEnv): Request {
  let kind: Request['kind'];
  let remote: string | undefined;
  let port: string | undefined;
  let encryption = false;
  let directSignIn = false;
  let packageManager: string | undefined;
  const words: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const word = argv[i] as string;
    if (word === '--instance') kind = 'instance';
    else if (word === '--app') kind = 'app';
    else if (word === '--remote') remote = argv[++i];
    else if (word.startsWith('--remote=')) remote = word.slice('--remote='.length);
    else if (word === '--port') port = argv[++i] ?? '';
    else if (word.startsWith('--port=')) port = word.slice('--port='.length);
    else if (word === '--encryption') encryption = true;
    else if (word === '--direct-sign-in') directSignIn = true;
    else if (word === '--package-manager') packageManager = argv[++i] ?? '';
    else if (word.startsWith('--package-manager='))
      packageManager = word.slice('--package-manager='.length);
    else if (word.startsWith('--'))
      throw new CreateError(
        `There is no option ${word}.`,
        2,
        'Use: npm create @sovereignfs instance <folder> [--remote URL], or app <folder> [--port N] [--encryption] [--direct-sign-in] [--package-manager pnpm|npm|yarn]',
      );
    else words.push(word);
  }
  if (kind === undefined && (words[0] === 'instance' || words[0] === 'app'))
    kind = words.shift() as 'instance' | 'app';
  if (kind === undefined) {
    const set = (value: string | undefined) =>
      value !== undefined && value !== '' && value !== 'false';
    if (set(env.npm_config_instance)) kind = 'instance';
    else if (set(env.npm_config_app)) kind = 'app';
  }
  if (words.length > 1)
    throw new CreateError(
      `Too many arguments: ${words.slice(1).join(' ')}.`,
      2,
      'Use: npm create @sovereignfs instance <folder>',
    );
  // npm keeps `--port` before `--` for itself, and hands it over as npm_config_port.
  port ??=
    env.npm_config_port === undefined || env.npm_config_port === ''
      ? undefined
      : env.npm_config_port;
  // npm keeps `--encryption` before `--` for itself too, and hands it over as npm_config_encryption.
  const flag = env.npm_config_encryption;
  if (flag !== undefined && flag !== '' && flag !== 'false') encryption = true;
  const direct = env.npm_config_direct_sign_in;
  if (direct !== undefined && direct !== '' && direct !== 'false') directSignIn = true;
  // And `--package-manager`, as npm_config_package_manager.
  packageManager ??=
    env.npm_config_package_manager === undefined || env.npm_config_package_manager === ''
      ? undefined
      : env.npm_config_package_manager;
  return {
    kind,
    dir: words[0],
    remote,
    port: port === undefined ? undefined : parsePort(port),
    encryption,
    directSignIn,
    packageManager: packageManager === undefined ? undefined : parsePackageManager(packageManager),
  };
}

/** Whether `dir` can be made into an instance: absent, or empty. Anything else is refused, and nothing is written. */
export async function checkEmpty(dir: string): Promise<void> {
  try {
    if ((await readdir(dir)).length > 0) {
      throw new CreateError(
        `${dir} is not empty.`,
        2,
        'Name a folder that does not exist yet, or is empty. Nothing was written.',
      );
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/**
 * Makes an instance repository (operator-cli §2): the files, `git init`, the toolkit installed from the lockfile, the remote if one
 * was given, and the first commit. It does not push.
 */
export async function createInstance(
  request: { dir: string; remote: string | undefined; cliVersion: string },
  io: CreateIo,
  exec: Exec,
  cwd: string,
): Promise<void> {
  const target = path.resolve(cwd, request.dir);
  await checkEmpty(target);
  const name =
    path
      .basename(target)
      .toLowerCase()
      .replace(/[^a-z0-9-_.]+/g, '-')
      .replace(/^[-_.]+/, '') || 'instance';

  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, 'package.json'), packageJson(name, request.cliVersion));
  await writeFile(path.join(target, 'sv'), LAUNCHER);
  await chmod(path.join(target, 'sv'), 0o755);
  await writeFile(path.join(target, '.gitignore'), GITIGNORE);
  await writeFile(path.join(target, 'README.md'), readme(name));
  // What an agent needs to look after the instance, when its operator hands that over.
  await writeFile(path.join(target, 'AGENTS.md'), agentsGuide(name));
  await writeFile(path.join(target, 'CLAUDE.md'), CLAUDE_GUIDE);
  io.err(`Wrote the files of ${name}.`);

  const step = async (label: string, command: string, args: string[], hint: string) => {
    const done = await exec(command, args, { cwd: target });
    if (done.code !== 0) {
      throw new CreateError(
        `${label} failed: ${(done.stderr || done.stdout).trim().split('\n').slice(-3).join(' ')}`,
        1,
        hint,
      );
    }
  };
  await step(
    'git init',
    'git',
    ['init', '--initial-branch=main'],
    'Is git installed? Then run the rest by hand: see README.md.',
  );
  // npm writes the lockfile, with the exact version and its integrity, and `npm ci` installs from it and from nothing else.
  await step(
    'Resolving the toolkit',
    'npm',
    ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
    `Check the network, then run npm install --package-lock-only in ${request.dir}, and ./sv.`,
  );
  await step(
    'Installing the toolkit',
    'npm',
    ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
    `Run ./sv in ${request.dir}: it installs the toolkit if it is missing.`,
  );
  // The skills for an agent are the toolkit's, so the one just installed writes them, and sv upgrade keeps them up to date.
  await step(
    'Writing the skills for an agent',
    'node',
    [path.join('node_modules', '@sovereignfs', 'cli', 'dist', 'sv.mjs'), 'skills'],
    `Run ./sv skills in ${request.dir}, then commit by hand.`,
  );
  if (request.remote) {
    await step(
      'git remote add',
      'git',
      ['remote', 'add', 'origin', request.remote],
      'Add it later with git remote add origin <url>.',
    );
  }
  // Someone who ignores an agent's folder on their whole machine keeps the skills there without committing them: git add would fail.
  const skills: string[] = [];
  for (const folder of ['.agents/skills', '.claude/skills']) {
    const ignored = await exec('git', ['check-ignore', '-q', '--', folder], { cwd: target });
    if (ignored.code !== 0) skills.push(folder);
  }
  await step(
    'git add',
    'git',
    [
      'add',
      '--',
      'package.json',
      'package-lock.json',
      'sv',
      '.gitignore',
      'README.md',
      'AGENTS.md',
      'CLAUDE.md',
      ...skills,
    ],
    '',
  );
  await step(
    'The first commit',
    'git',
    ['commit', '-m', 'Create the instance'],
    'git needs a name and an email: git config --global user.name ... and user.email ..., then commit by hand.',
  );
  io.err(`Made ${name}. Next:\n  cd ${request.dir}\n  ./sv setup`);
}
