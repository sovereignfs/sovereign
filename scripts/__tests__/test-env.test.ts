/**
 * Under the pre-push hook in a worktree, git's absolute `GIT_DIR` reached the tests' own `git` and made it act on this repository:
 * 200 tests failed and the worktree's index was emptied. The tests' setup now drops the variables that name a repository.
 *
 * On a machine whose git config signs every commit, with the key in a file only some folders include, every commit a test made in a
 * temporary folder died ("either user.signingkey or gpg.ssh.defaultKeyCommand needs to be configured") and 50 tests failed whatever
 * the change. The setup now tells every git a test spawns not to sign.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { forgetRepository, neverSign, UNSIGNED } from '../lib/test-env';

const folders: string[] = [];
const folder = () => {
  // Its real path: macOS reaches its temporary folder through a link, and git answers with where it really is.
  const made = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'sv-test-env-')));
  folders.push(made);
  return made;
};
afterEach(() => {
  for (const made of folders.splice(0)) rmSync(made, { recursive: true, force: true });
});

const gitDir = (cwd: string, env: NodeJS.ProcessEnv) =>
  execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd, env, encoding: 'utf8' }).trim();

describe('the tests’ environment', () => {
  it('has no variable that names a repository when a test starts', () => {
    expect(process.env.GIT_DIR).toBeUndefined();
    expect(process.env.GIT_INDEX_FILE).toBeUndefined();
    expect(process.env.GIT_WORK_TREE).toBeUndefined();
  });

  it('has the git configuration the setup gave it on purpose, and no other', () => {
    // `GIT_CONFIG_COUNT` and its numbered entries are the one thing of this kind a test starts with: the setup sets them so that no git
    // a test spawns signs a commit or a tag (`neverSign`). Anything else of that name is a hook's, or a machine's, leaking in.
    expect(process.env.GIT_CONFIG).toBeUndefined();
    expect(process.env.GIT_CONFIG_PARAMETERS).toBeUndefined();
    const entries = Object.keys(process.env)
      .filter((name) => /^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/.test(name))
      .sort();
    expect(entries).toEqual(
      [
        'GIT_CONFIG_COUNT',
        ...UNSIGNED.flatMap((_, i) => [`GIT_CONFIG_KEY_${i}`, `GIT_CONFIG_VALUE_${i}`]),
      ].sort(),
    );
    expect(process.env.GIT_CONFIG_COUNT).toBe(String(UNSIGNED.length));
    UNSIGNED.forEach(([key, value], i) => {
      expect(process.env[`GIT_CONFIG_KEY_${i}`]).toBe(key);
      expect(process.env[`GIT_CONFIG_VALUE_${i}`]).toBe(value);
    });
  });

  it('lets a git in a folder of its own find that folder, not the repository a hook named', () => {
    const outer = folder();
    execFileSync('git', ['init', '--quiet', outer]);
    const own = folder();
    execFileSync('git', ['init', '--quiet', own]);
    // What a hook run in a worktree hands its children.
    const hooked = {
      ...process.env,
      GIT_DIR: path.join(outer, '.git'),
      GIT_INDEX_FILE: path.join(outer, '.git', 'index'),
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.bare',
      GIT_CONFIG_VALUE_0: 'false',
    };
    expect(gitDir(own, hooked)).toBe(path.join(outer, '.git'));
    forgetRepository(hooked);
    expect(
      Object.keys(hooked).filter((name) => /^GIT_(DIR|INDEX_FILE|CONFIG_)/.test(name)),
    ).toEqual([]);
    expect(gitDir(own, hooked)).toBe(path.join(own, '.git'));
  });

  it('lets a git commit and tag in a folder of its own where the machine’s config signs everything', () => {
    // The machine of the failure: signing on for every commit and tag, over SSH, and no key named where the repository is. The
    // test supplies it, since a machine that runs the tests may sign nothing, and gives it to the one child's environment only.
    const machine = folder();
    const config = path.join(machine, 'gitconfig');
    writeFileSync(
      config,
      '[commit]\n\tgpgsign = true\n[tag]\n\tgpgsign = true\n[gpg]\n\tformat = ssh\n',
    );
    const asMachine: NodeJS.ProcessEnv = {
      ...process.env,
      GIT_CONFIG_GLOBAL: config,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'T',
      GIT_AUTHOR_EMAIL: 't@sovereign.local',
      GIT_COMMITTER_NAME: 'T',
      GIT_COMMITTER_EMAIL: 't@sovereign.local',
    };
    const makeRepositoryAndCommit = (env: NodeJS.ProcessEnv) => {
      const own = folder();
      const run = (...args: string[]) =>
        execFileSync('git', args, { cwd: own, env, encoding: 'utf8', stdio: 'pipe' });
      run('init', '--quiet', '--initial-branch=main');
      run('commit', '--quiet', '--allow-empty', '-m', 'first');
      run('tag', '-a', 'v1', '-m', 'v1');
      return run('rev-parse', '--verify', '--quiet', 'refs/tags/v1').trim();
    };

    // The environment a test starts with signs nothing, though the machine's config says to.
    expect(makeRepositoryAndCommit(asMachine)).toMatch(/^[0-9a-f]{40,64}$/);

    // And the machine's config does sign, so the line above shows the setup at work: without it the same commands fail.
    const withoutSetup = { ...asMachine };
    forgetRepository(withoutSetup);
    expect(() => makeRepositoryAndCommit(withoutSetup)).toThrow();
  });

  it('replaces the git configuration an outer environment named with the entries that stop signing', () => {
    const env: NodeJS.ProcessEnv = {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'commit.gpgsign',
      GIT_CONFIG_VALUE_0: 'true',
    };
    forgetRepository(env);
    expect(env).toEqual({});
    neverSign(env);
    expect(env).toEqual({
      GIT_CONFIG_COUNT: '2',
      GIT_CONFIG_KEY_0: 'commit.gpgsign',
      GIT_CONFIG_VALUE_0: 'false',
      GIT_CONFIG_KEY_1: 'tag.gpgsign',
      GIT_CONFIG_VALUE_1: 'false',
    });
  });
});
