import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { isDeployPath, receive } from '../server/receive.js';
import type { Remote } from '../server/remote.js';
import { readArchive } from '../server/tar.js';
import { isKnownPath } from '../suite/files.js';
import type { ContainerApp, Lock, Suite } from '../suite/types.js';
import { NOTES_IMAGE, setUpWorld, sv } from '../testing/commands.js';
import { makeWorld, manifestOf, type World } from '../testing/world.js';

const API = 'ghcr.io/example/board-api:2.4.1';
const WEB = 'ghcr.io/example/board-web:2.4.1';

let world: World;
afterEach(() => world.cleanup());
const file = (name: string) => readFileSync(path.join(world.root, name), 'utf8');
const write = (name: string, text: string) => {
  mkdirSync(path.dirname(path.join(world.root, name)), { recursive: true });
  writeFileSync(path.join(world.root, name), text);
};
const suite = () => parse(file('suite.yml')) as Suite;
const lock = () => parse(file('suite.lock')) as Lock;
const board = () => suite().apps?.board as ContainerApp;

const ready = async (options: Parameters<typeof makeWorld>[0] = {}) => {
  world = makeWorld({
    images: { [API]: {}, [WEB]: {}, [NOTES_IMAGE]: { manifest: manifestOf() } },
    ...options,
  });
  await setUpWorld(world, '--deploy', 'ssh');
};

const addBoard = (...extra: string[]) =>
  sv(world, 'app', 'add', 'board', '--container', '--image', API, '--port', '8080', ...extra);

/** A second service and routes, written in suite.yml as an operator would, with a file and a secret. */
const twoServices = async () => {
  await ready();
  await addBoard();
  const text = file('suite.yml').replace(
    / {4}services:\n {6}app:\n(?: {8}.*\n)+/,
    `    services:
      api:
        image: ${API}
        secrets: [BOARD_signing_key]
        database:
          url: BOARD_DATABASE_URL
        files:
          /etc/board/config.toml: api.toml
        volumes: [/var/lib/board]
        publish: ['7400/udp']
      web:
        image: ${WEB}
    routes:
      - path: [/api/*]
        to: api:8080
      - to: web:3000
`,
  );
  write('suite.yml', text);
};

describe('sv app add --container', () => {
  it('writes an app of one service, pins its image, and says what it does not get', async () => {
    await ready();
    const done = await addBoard(
      '--host',
      'board.example.net',
      '--health',
      '/healthz',
      '--volume',
      '/var/lib/board',
      '--publish',
      '7400/udp',
      '--env',
      'BOARD_PUBLIC_URL=https://board.example.net',
    );
    expect(done.code).toBe(0);
    expect(board()).toEqual({
      container: true,
      host: 'board.example.net',
      services: {
        app: {
          image: API,
          port: 8080,
          env: { BOARD_PUBLIC_URL: 'https://board.example.net' },
          volumes: ['/var/lib/board'],
          publish: ['7400/udp'],
          health: { port: 8080, path: '/healthz' },
        },
      },
    });
    expect(lock().containers).toEqual({
      board: { app: { ref: API, digest: `sha256:${'a'.repeat(64)}` } },
    });
    expect(done.text).toContain('https://board.example.net');
    expect(done.text).toContain('no sign-in and no launcher entry');
    expect(done.text).toContain('No backup holds its volumes');
  });

  it('answers at its name under the domain when it is given no host', async () => {
    await ready();
    const done = await addBoard();
    expect(done.text).toContain('https://board.sovereign.local');
    expect(done.text).not.toContain('volumes');
  });

  it.each([
    [['--container', '--image', API], 'needs --image REF and --port'],
    [['--container', '--port', '80'], 'needs --image REF and --port'],
    [['--container', '--image', API, '--port', '0'], 'takes a port'],
    [['--container', '--image', API, '--port', 'web'], 'takes a port'],
    [['--container', '--image', API, '--port', '80', '--publish', '443/tcp'], 'only the proxy'],
    [['--container', '--image', API, '--port', '80', '--host', 'sovereign.local'], 'same address'],
    [['--container', '--image', API, '--port', '80', '--health', 'healthz'], 'health'],
    [['--container', '--external', '--image', API, '--port', '80'], 'not both'],
    [['--container', '--image', 'ghcr.io/example/board:latest', '--port', '80'], 'image'],
  ])('refuses %j, and writes nothing', async (words, said) => {
    await ready();
    const before = file('suite.yml');
    const done = await sv(world, 'app', 'add', 'board', ...words);
    expect(done.code).toBe(2);
    expect(done.text).toContain(said);
    expect(file('suite.yml')).toBe(before);
  });

  it('needs a name', async () => {
    await ready();
    const done = await sv(world, 'app', 'add', '--container', '--image', API, '--port', '80');
    expect(done.code).toBe(2);
    expect(done.text).toContain('Usage');
  });
});

describe('sv app update, list and remove, for a container app', () => {
  it('changes the host, the image and the variables of its one service', async () => {
    await ready();
    await addBoard('--env', 'A=1');
    const done = await sv(
      world,
      'app',
      'update',
      'board',
      '--host',
      'b.example.net',
      '--image',
      WEB,
      '--env',
      'B=2',
      '--unset-env',
      'A',
    );
    expect(done.code).toBe(0);
    expect(board().host).toBe('b.example.net');
    expect(board().services.app).toMatchObject({ image: WEB, env: { B: '2' } });
    expect(lock().containers?.board?.app?.ref).toBe(WEB);
    await sv(world, 'app', 'update', 'board', '--host', 'default');
    expect(board().host).toBeUndefined();
  });

  it('needs --service when there are several, and changes only that one', async () => {
    await twoServices();
    const which = await sv(world, 'app', 'update', 'board', '--image', WEB);
    expect(which.code).toBe(2);
    expect(which.text).toContain('say which with --service');
    expect(which.text).toContain('api, web');
    const wrong = await sv(world, 'app', 'update', 'board', '--service', 'x', '--env', 'A=1');
    expect(wrong.text).toContain('x is not a service of board');
    const done = await sv(world, 'app', 'update', 'board', '--service', 'web', '--env', 'A=1');
    expect(done.code).toBe(0);
    expect(board().services.web?.env).toEqual({ A: '1' });
    expect(board().services.api?.env).toBeUndefined();
    const alone = await sv(
      world,
      'app',
      'update',
      'board',
      '--service',
      'web',
      '--host',
      'default',
    );
    expect(alone.text).toContain('--service goes with');
  });

  it.each([
    [['--manifest', 'https://x.sovereign.local/m.json'], '--manifest is for hosted apps'],
    [['--redirect', 'https://x.sovereign.local/cb'], '--redirect is for external apps'],
    [['--description', 'A board'], 'apps with a launcher entry'],
    [['--hide'], 'apps with a launcher entry'],
  ])('refuses %j', async (words, said) => {
    await ready();
    await addBoard();
    const done = await sv(world, 'app', 'update', 'board', ...words);
    expect(done.code).toBe(2);
    expect(done.text).toContain(said);
  });

  it('keeps --host and --service for container apps', async () => {
    await ready();
    await sv(world, 'app', 'add', 'notes', '--image', NOTES_IMAGE, '--yes');
    const done = await sv(world, 'app', 'update', 'notes', '--host', 'n.example.net');
    expect(done.text).toContain('--host is for container apps');
  });

  it('shares out connections to one whose service asks for a database, and refuses what does not fit', async () => {
    await twoServices();
    expect((await sv(world, 'app', 'update', 'board', '--connections', '4')).code).toBe(0);
    expect(board().connections).toBe(4);
    expect((await sv(world, 'database', 'set', '--max-connections', '40')).code).toBe(0);
    const over = await sv(world, 'app', 'update', 'board', '--connections', '40');
    expect(over.code).toBe(2);
    expect(over.text).toContain('board 42');
    const shown = await sv(world, 'database', '--json');
    expect(JSON.parse(shown.out.join('\n')).roles).toContainEqual({
      name: 'board',
      pool: 4,
      limit: 6,
      pooled: false,
    });
  });

  it('lists it with its address and its images', async () => {
    await twoServices();
    const done = await sv(world, 'app', 'list');
    expect(done.out).toContain(`board\tcontainer\thttps://board.sovereign.local\t${API}, ${WEB}`);
    const json = await sv(world, 'app', 'list', '--json');
    expect(JSON.parse(json.out.join('\n')).apps[0]).toEqual({
      name: 'board',
      kind: 'container',
      services: { api: API, web: WEB },
      address: 'https://board.sovereign.local',
    });
  });

  it('says that no backup holds the volumes a purge deletes', async () => {
    await twoServices();
    const done = await sv(world, 'app', 'remove', 'board', '--purge', '--yes-delete-data', 'board');
    expect(done.code).toBe(0);
    expect(done.text).toContain('No backup holds board’s volumes');
    expect(suite().purge).toEqual(['board']);
    expect(lock().containers).toBeUndefined();
  });
});

describe('sv secret, for a container app', () => {
  it('takes a name a service lists, however it is written, and no other', async () => {
    await twoServices();
    world.said.stdin = 'the value';
    const done = await sv(world, 'secret', 'set', 'BOARD_signing_key', '--app', 'board');
    expect(done.code).toBe(0);
    expect(Object.keys(parse(file('secrets.age.yml')).board)).toEqual(['BOARD_signing_key']);
    const other = await sv(world, 'secret', 'set', 'BOARD_OTHER', '--app', 'board');
    expect(other.code).toBe(2);
    expect(other.text).toContain('No service of board lists BOARD_OTHER');
    expect(other.text).toContain('BOARD_signing_key');
  });

  it('has no client secret to change or show', async () => {
    await twoServices();
    const rotate = await sv(world, 'secret', 'rotate', 'board', '--yes');
    expect(rotate.code).toBe(2);
    expect(rotate.text).toContain('no client secret to change');
    const show = await sv(world, 'app', 'show', 'board', '--secret');
    expect(show.code).toBe(2);
    expect(show.text).toContain('has no client secret');
  });
});

describe('sv push, with a container app', () => {
  const pushed = async () => {
    await twoServices();
    write('files/board/api.toml', 'level = "info"\n');
    world.said.stdin = 'the value';
    await sv(world, 'secret', 'set', 'BOARD_signing_key', '--app', 'board');
  };

  it('commits files/, and sv deploy sends it', async () => {
    await pushed();
    const done = await sv(world, 'push');
    expect(done.code).toBe(0);
    expect(world.git('ls-files', 'files').trim()).toBe('files/board/api.toml');
    let sent: Buffer | undefined;
    const remote: Remote = async (_target, words, options) => {
      if (words[1] === 'deploy') sent = Buffer.from(options?.input ?? '');
      return { code: 0, stdout: '', stderr: '' };
    };
    world.ctx.remote = remote;
    expect((await sv(world, 'deploy')).code).toBe(0);
    expect(readArchive(sent as Buffer, isKnownPath).map((entry) => entry.name)).toContain(
      'files/board/api.toml',
    );
  });

  it('refuses a file that is named and not there, and a secret with no value', async () => {
    await twoServices();
    const done = await sv(world, 'push');
    expect(done.code).toBe(2);
    expect(done.text).toContain('lists the secret BOARD_signing_key, which has no value');
    expect(done.text).toContain('files/board/api.toml is not a file that is there');
  });

  it('refuses a file git ignores, and a name the server would not take', async () => {
    await pushed();
    write('.gitignore', '*.toml\n');
    expect((await sv(world, 'push')).text).toContain('is ignored by git');
    write('.gitignore', '');
    write('files/notes.txt', 'in no app’s folder');
    const done = await sv(world, 'push');
    expect(done.code).toBe(2);
    expect(done.text).toContain('files/notes.txt: is not a name a file here may have');
  });

  it('refuses a deployment of a file that is changed and not committed', async () => {
    await pushed();
    await sv(world, 'push');
    write('files/board/api.toml', 'level = "debug"\n');
    world.ctx.remote = async () => ({ code: 0, stdout: '', stderr: '' });
    const done = await sv(world, 'deploy');
    expect(done.code).toBe(2);
    expect(done.text).toContain('files/board/api.toml');
  });
});

describe('sv status and sv doctor, for a container app', () => {
  it('say its kind, its address and the ports it publishes', async () => {
    await twoServices();
    const state = {
      state: {
        commit: 'a'.repeat(40),
        core: { version: suite().core.version, healthy: true },
        apps: { board: { kind: 'container', healthy: true } },
      },
      containers: [],
      deploying: false,
    };
    world.ctx.remote = async (_target, words) => ({
      code: 0,
      stdout:
        words[1] === 'status'
          ? JSON.stringify(state)
          : JSON.stringify({ protocol: 1, docker: {}, freeBytes: null, toolkitImage: null }),
      stderr: '',
    });
    const status = await sv(world, 'status');
    expect(status.text).toContain('board: healthy, container app at https://board.sovereign.local');
    const doctor = await sv(world, 'doctor');
    expect(doctor.text).toContain('DNS for board.sovereign.local');
    expect(doctor.text).toContain('Published ports: 7400/udp (board’s api)');
  });
});

describe('the server, asked about a container app', () => {
  const asked = async (line: string) => {
    const dir = world.home;
    writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({ schema: 1, apps: { board: { kind: 'container' } } }),
    );
    return receive(
      {
        docker: async () => ({ code: 0, stdout: '', stderr: '' }),
        follow: async () => 0,
      } as unknown as Parameters<typeof receive>[0],
      {
        line,
        deployOnly: false,
        stateDir: dir,
        stdin: async () => Buffer.alloc(0),
        out: () => undefined,
      },
    );
  };

  it('takes the files of an app from a deployment, and no other file beside them', () => {
    expect(isDeployPath('files/board/conf/a.toml')).toBe(true);
    for (const name of ['files/a.toml', 'files/board/../../etc/x', 'files/board', 'file/board/a'])
      expect(isDeployPath(name), name).toBe(false);
  });

  it('has no client secret to give or to change', async () => {
    await ready();
    await expect(asked('app board --secret')).rejects.toThrow('has no client secret');
    await expect(asked('rotate board')).rejects.toThrow('no secret to change');
  });
});
