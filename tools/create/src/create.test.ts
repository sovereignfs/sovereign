import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CreateError, createInstance, readRequest, type CreateIo, type Exec } from './create.js';
import { LAUNCHER } from './templates.js';

const folders: string[] = [];
const temp = () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'sv-create-'));
  folders.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const git = {
  GIT_AUTHOR_NAME: 'T',
  GIT_AUTHOR_EMAIL: 't@sovereign.local',
  GIT_COMMITTER_NAME: 'T',
  GIT_COMMITTER_EMAIL: 't@sovereign.local',
};
Object.assign(process.env, git);

/** Real git, and an npm that does what the real one would leave behind, so no network is needed. */
function toolchain(options: { npmFails?: boolean } = {}) {
  const calls: string[] = [];
  const exec: Exec = async (command, args, { cwd }) => {
    calls.push(`${command} ${args.join(' ')}`);
    if (command === 'npm') {
      if (options.npmFails)
        return { code: 1, stdout: '', stderr: 'npm error code E404\nnpm error 404 Not Found\n' };
      if (args[0] === 'install')
        writeFileSync(path.join(cwd, 'package-lock.json'), '{"lockfileVersion":3}\n');
      if (args[0] === 'ci')
        mkdirSync(path.join(cwd, 'node_modules', '@sovereignfs', 'cli'), { recursive: true });
      return { code: 0, stdout: '', stderr: '' };
    }
    if (command === 'node') {
      // What `sv skills` leaves: the same skill where each agent looks.
      for (const folder of ['.claude', '.agents']) {
        const skill = path.join(cwd, folder, 'skills', 'sv-infra-triage');
        mkdirSync(skill, { recursive: true });
        writeFileSync(path.join(skill, 'SKILL.md'), '# Triage\n');
      }
      return { code: 0, stdout: '', stderr: '' };
    }
    const done = spawnSync(command, [...args], { cwd, encoding: 'utf8' });
    return { code: done.status ?? 1, stdout: done.stdout, stderr: done.stderr };
  };
  const said: string[] = [];
  const io: CreateIo = {
    err: (line) => said.push(line),
    interactive: false,
    ask: () => Promise.reject(new Error('unexpected')),
  };
  return { exec, calls, said, io };
}

describe('what npm create was asked', () => {
  const read = (argv: string[], env: NodeJS.ProcessEnv = {}) => readRequest(argv, env);

  it('is a word and a folder, which needs no -- on any package manager', () => {
    expect(read(['instance', 'my-instance'])).toEqual({
      kind: 'instance',
      dir: 'my-instance',
      remote: undefined,
      encryption: false,
      directSignIn: false,
      packageManager: undefined,
    });
    expect(read(['instance', 'x', '--remote', 'git@sovereign.local:me/x.git']).remote).toBe(
      'git@sovereign.local:me/x.git',
    );
    expect(read(['instance', 'x', '--remote=u']).remote).toBe('u');
    expect(read(['app', 'a']).kind).toBe('app');
  });

  it('may be the flag in place of the word, from the arguments or from what npm kept for itself', () => {
    expect(read(['--instance', 'x'])).toMatchObject({ kind: 'instance', dir: 'x' });
    expect(read(['--app', 'x']).kind).toBe('app');
    expect(read(['x'], { npm_config_instance: 'true' })).toMatchObject({
      kind: 'instance',
      dir: 'x',
    });
    expect(read(['x'], { npm_config_app: 'true' }).kind).toBe('app');
    expect(read(['x'], { npm_config_instance: 'false' }).kind).toBeUndefined();
  });

  it('may name the port of an app, from the arguments or from what npm kept for itself, and refuses one it cannot bind', () => {
    expect(read(['app', 'a', '--port', '3005']).port).toBe(3005);
    expect(read(['app', 'a', '--port=3005']).port).toBe(3005);
    expect(read(['app', 'a'], { npm_config_port: '4000' }).port).toBe(4000);
    expect(read(['app', 'a']).port).toBeUndefined();
    for (const bad of ['80', '0', '65536', '30a', '3.5', '']) {
      expect(() => read(['app', 'a', `--port=${bad}`]), bad).toThrow(CreateError);
    }
    expect(() => read(['app', 'a', '--port'])).toThrow(CreateError);
  });

  it('may ask for an app with encrypted notes, from the arguments or from what npm kept for itself', () => {
    expect(read(['app', 'a', '--encryption']).encryption).toBe(true);
    expect(read(['app', 'a'], { npm_config_encryption: 'true' }).encryption).toBe(true);
    expect(read(['app', 'a'], { npm_config_encryption: 'false' }).encryption).toBe(false);
    expect(read(['app', 'a']).encryption).toBe(false);
    expect(read(['app', 'a', '--direct-sign-in']).directSignIn).toBe(true);
    expect(read(['app', 'a'], { npm_config_direct_sign_in: 'true' }).directSignIn).toBe(true);
    expect(read(['app', 'a']).directSignIn).toBe(false);
  });

  it('may name the app’s package manager, from the arguments or from what npm kept for itself', () => {
    expect(read(['app', 'a', '--package-manager', 'yarn']).packageManager).toBe('yarn');
    expect(read(['app', 'a', '--package-manager=npm']).packageManager).toBe('npm');
    expect(read(['app', 'a'], { npm_config_package_manager: 'pnpm' }).packageManager).toBe('pnpm');
    expect(read(['app', 'a']).packageManager).toBeUndefined();
    for (const bad of ['bun', '', 'PNPM'])
      expect(() => read(['app', 'a', `--package-manager=${bad}`]), bad).toThrow(CreateError);
  });

  it('is nothing to go on when there is no word, and says what is wrong with an odd option or too many words', () => {
    expect(read([])).toEqual({
      kind: undefined,
      dir: undefined,
      remote: undefined,
      encryption: false,
      directSignIn: false,
      packageManager: undefined,
    });
    expect(() => read(['instance', 'a', 'b'])).toThrow('Too many arguments');
    expect(() => read(['instance', 'a', '--force'])).toThrow(CreateError);
  });
});

describe('making an instance repository', () => {
  const make = async (target: string, tools = toolchain(), remote?: string) => {
    const cwd = temp();
    await createInstance({ dir: target, remote, cliVersion: '0.1.0' }, tools.io, tools.exec, cwd);
    return { cwd, dir: path.join(cwd, target), ...tools };
  };

  it('writes the files, pins the toolkit exactly, installs from the lockfile, and makes the first commit without pushing', async () => {
    const made = await make('my-instance');
    const pkg = JSON.parse(readFileSync(path.join(made.dir, 'package.json'), 'utf8')) as {
      name: string;
      private: boolean;
      dependencies: Record<string, string>;
    };
    expect(pkg).toMatchObject({
      name: 'my-instance',
      private: true,
      dependencies: { '@sovereignfs/cli': '0.1.0' },
    });
    expect(readFileSync(path.join(made.dir, '.gitignore'), 'utf8')).toContain('age.key');
    expect(readFileSync(path.join(made.dir, '.gitignore'), 'utf8')).toMatch(/^\.backups\/$/m);
    expect(statSync(path.join(made.dir, 'sv')).mode & 0o111).not.toBe(0);
    expect(made.calls).toEqual([
      'git init --initial-branch=main',
      'npm install --package-lock-only --ignore-scripts --no-audit --no-fund',
      'npm ci --ignore-scripts --no-audit --no-fund',
      'node node_modules/@sovereignfs/cli/dist/sv.mjs skills',
      'git check-ignore -q -- .agents/skills',
      'git check-ignore -q -- .claude/skills',
      'git add -- package.json package-lock.json sv .gitignore README.md AGENTS.md CLAUDE.md .agents/skills .claude/skills',
      'git commit -m Create the instance',
    ]);
    const files = execFileSync('git', ['ls-files'], { cwd: made.dir, encoding: 'utf8' })
      .trim()
      .split('\n')
      .sort();
    expect(files).toEqual([
      '.agents/skills/sv-infra-triage/SKILL.md',
      '.claude/skills/sv-infra-triage/SKILL.md',
      '.gitignore',
      'AGENTS.md',
      'CLAUDE.md',
      'README.md',
      'package-lock.json',
      'package.json',
      'sv',
    ]);
    expect(execFileSync('git', ['remote'], { cwd: made.dir, encoding: 'utf8' })).toBe('');
    expect(made.said.join('\n')).toContain('./sv setup');
  });

  it('writes a guide for an agent the operator asks to look after the instance, which Claude Code reads too', async () => {
    const made = await make('my-instance');
    const agents = readFileSync(path.join(made.dir, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('**my-instance**');
    for (const rule of [
      // How a change is made, and nothing done on the server around the toolkit.
      './sv status',
      './sv push -m',
      './sv deploy',
      './sv rollback',
      'Never reach the server around it',
      // What it never does: secrets, keys, data.
      './sv app show --secret',
      './sv backup --unencrypted',
      'age.key',
      './sv app remove --purge',
      './sv restore',
      'writing `suite.lock` or `secrets.age.yml` by hand',
      // Commits, and the operator's own rules.
      'Co-Authored-By: <the agent',
      '## Rules of this instance',
    ])
      expect(agents, rule).toContain(rule);
    // It is for any agent: only a file or folder is named for one.
    expect(agents.replaceAll(/`(CLAUDE\.md|\.claude\/skills\/)`/g, '')).not.toMatch(
      /claude|codex|copilot|gemini|anthropic|openai/i,
    );
    // Every command it names is one the toolkit has: sv backups, sv app upgrade and sv rollback --list are specified and not built.
    expect(agents).not.toContain('--list');
    const commands = new Set(
      [...agents.matchAll(/\.\/sv ([a-z]+(?: [a-z]+)?)/g)].map((m) => m[1] as string),
    );
    const known =
      /^(status|doctor|logs|push|deploy|rollback|backup|restore|seed|setup|skills|upgrade|database( set)?|app (add|update|remove|list|show)|secret( list| set| rotate)?|server bootstrap|key recovery)$/;
    for (const command of commands) expect(command, command).toMatch(known);
    const claude = readFileSync(path.join(made.dir, 'CLAUDE.md'), 'utf8');
    expect(claude).toContain('@AGENTS.md');
  });

  it('lists in the guide exactly the skills the toolkit ships', async () => {
    const made = await make('my-instance');
    const agents = readFileSync(path.join(made.dir, 'AGENTS.md'), 'utf8');
    const listed = [...new Set([...agents.matchAll(/`(sv-infra-[a-z-]+)`/g)].map((m) => m[1]))];
    const shipped = readdirSync(new URL('../../cli/skills', import.meta.url));
    expect(listed.sort()).toEqual(shipped.sort());
  });

  it('leaves out of the commit a skills folder that git ignores, and still finishes', async () => {
    const tools = toolchain();
    const exec: Exec = async (command, args, options) => {
      const done = await tools.exec(command, args, options);
      if (args[0] === 'init')
        writeFileSync(path.join(options.cwd, '.git', 'info', 'exclude'), '.claude/\n');
      return done;
    };
    const made = await make('x', { ...tools, exec });
    const files = execFileSync('git', ['ls-files'], { cwd: made.dir, encoding: 'utf8' });
    expect(files).toContain('.agents/skills/');
    expect(files).not.toContain('.claude/');
  });

  it('adds the remote as origin when given one, and still does not push', async () => {
    const made = await make('x', toolchain(), 'git@sovereign.local:me/x.git');
    expect(
      execFileSync('git', ['remote', 'get-url', 'origin'], {
        cwd: made.dir,
        encoding: 'utf8',
      }).trim(),
    ).toBe('git@sovereign.local:me/x.git');
    expect(made.calls.some((call) => call.startsWith('git push'))).toBe(false);
  });

  it('works in a folder that exists and is empty', async () => {
    const cwd = temp();
    mkdirSync(path.join(cwd, 'empty'));
    const tools = toolchain();
    await createInstance(
      { dir: 'empty', remote: undefined, cliVersion: '0.1.0' },
      tools.io,
      tools.exec,
      cwd,
    );
    expect(existsSync(path.join(cwd, 'empty', 'package.json'))).toBe(true);
  });

  it('refuses a folder with anything in it, and writes nothing', async () => {
    const cwd = temp();
    mkdirSync(path.join(cwd, 'taken'));
    writeFileSync(path.join(cwd, 'taken', 'mine.txt'), 'keep me');
    const tools = toolchain();
    const error = await createInstance(
      { dir: 'taken', remote: undefined, cliVersion: '0.1.0' },
      tools.io,
      tools.exec,
      cwd,
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CreateError);
    expect((error as CreateError).exitCode).toBe(2);
    expect(existsSync(path.join(cwd, 'taken', 'package.json'))).toBe(false);
    expect(tools.calls).toEqual([]);
  });

  it('fails, saying how to carry on by hand, when npm cannot resolve the toolkit', async () => {
    const cwd = temp();
    const tools = toolchain({ npmFails: true });
    const error = await createInstance(
      { dir: 'x', remote: undefined, cliVersion: '0.1.0' },
      tools.io,
      tools.exec,
      cwd,
    ).catch((e: unknown) => e);
    expect((error as CreateError).exitCode).toBe(1);
    expect((error as CreateError).message).toContain('Resolving the toolkit failed');
    expect((error as CreateError).hint).toContain('npm install --package-lock-only');
  });

  it('names the repository after the folder, in a name npm accepts', async () => {
    const made = await make('My Instance!');
    expect(
      (JSON.parse(readFileSync(path.join(made.dir, 'package.json'), 'utf8')) as { name: string })
        .name,
    ).toBe('my-instance-');
  });
});

describe('the launcher (operator-cli §3)', () => {
  /** A folder with the launcher in it, and a PATH holding stand-ins for node and npm. */
  function launcherWorld(options: { node?: string; withToolkit?: boolean } = {}) {
    const root = temp();
    const bin = temp();
    const log = path.join(root, 'log.txt');
    writeFileSync(path.join(root, 'sv'), LAUNCHER);
    chmodSync(path.join(root, 'sv'), 0o755);
    const tool = (name: string, body: string) => {
      writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`);
      chmodSync(path.join(bin, name), 0o755);
    };
    const realNode = process.execPath;
    tool(
      'node',
      options.node
        ? `case "$*" in *versions*) echo ${options.node};; *) echo "node $*" >> "${log}";; esac`
        : `exec "${realNode}" "$@"`,
    );
    tool(
      'npm',
      `echo "npm $*" >> "${log}"; mkdir -p node_modules/@sovereignfs/cli/dist; printf 'console.log(JSON.stringify({ root: process.env.SV_ROOT, args: process.argv.slice(2) }));' > node_modules/@sovereignfs/cli/dist/sv.mjs`,
    );
    tool('npx', `echo "npx $*" >> "${log}"; exit 99`);
    if (options.withToolkit) {
      mkdirSync(path.join(root, 'node_modules', '@sovereignfs', 'cli', 'dist'), {
        recursive: true,
      });
      writeFileSync(
        path.join(root, 'node_modules', '@sovereignfs', 'cli', 'dist', 'sv.mjs'),
        'console.log(JSON.stringify({ root: process.env.SV_ROOT, args: process.argv.slice(2) }));',
      );
    }
    const run = (args: string[], cwd = root) =>
      spawnSync(path.join(root, 'sv'), args, {
        cwd,
        encoding: 'utf8',
        env: { PATH: `${bin}:/usr/bin:/bin` },
      });
    return { root, run, log: () => (existsSync(log) ? readFileSync(log, 'utf8') : '') };
  }

  it('is valid POSIX shell', () => {
    const dir = temp();
    writeFileSync(path.join(dir, 'sv'), LAUNCHER);
    expect(spawnSync('sh', ['-n', path.join(dir, 'sv')]).status).toBe(0);
  });

  it('runs the toolkit that is installed, with the repository’s root and the arguments, from any folder inside it', () => {
    const world = launcherWorld({ withToolkit: true });
    mkdirSync(path.join(world.root, 'overrides', 'deep'), { recursive: true });
    const done = world.run(['app', 'list'], path.join(world.root, 'overrides', 'deep'));
    expect(done.status).toBe(0);
    expect(JSON.parse(done.stdout)).toEqual({
      root: execFileSync('sh', ['-c', `cd "${world.root}" && pwd -P`], { encoding: 'utf8' }).trim(),
      args: ['app', 'list'],
    });
    expect(world.log()).toBe('');
  });

  it('installs from the lockfile with npm ci, and nothing else that fetches, when the toolkit is missing', () => {
    const world = launcherWorld();
    const done = world.run(['--version']);
    expect(done.status).toBe(0);
    expect(world.log()).toBe('npm ci --ignore-scripts --no-audit --no-fund\n');
    expect(world.log()).not.toContain('npx');
    expect(JSON.parse(done.stdout).args).toEqual(['--version']);
  });

  it('stops, saying so, when Node is older than the toolkit supports', () => {
    const world = launcherWorld({ node: '22' });
    const done = world.run(['setup']);
    expect(done.status).toBe(2);
    expect(done.stderr).toContain('needs Node 24 or newer');
    expect(world.log()).not.toContain('npm');
  });

  it('stops, saying so, when there is no Node', () => {
    const world = launcherWorld();
    const done = spawnSync(path.join(world.root, 'sv'), [], {
      encoding: 'utf8',
      env: { PATH: '/nonexistent' },
    });
    expect(done.status).toBe(2);
    expect(done.stderr).toContain('node was not found');
  });
});
