import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { Failed, Refused } from '../errors.js';
import { receive } from '../server/receive.js';
import { FakeDocker, fakeHost } from '../testing/fake-host.js';
import { makeSource, type Source } from '../testing/source.js';
import { fakeRegistry, manifestOf } from '../testing/world.js';
import type { ContainerApp, Suite } from '../suite/types.js';
import { apply, type ApplyOptions } from './apply.js';
import { takeBackup } from './backup.js';
import type { State } from './state.js';

const API = 'ghcr.io/example/board-api:2.4.1';
const WEB = 'ghcr.io/example/board-web:2.4.1';
const NOTES = 'ghcr.io/example/notes:1.2.0';
const HOST = 'board.example.net';
const KEY = 'a-signing-key with $HOME and a\nsecond line';

const sources: Source[] = [];
afterEach(() => {
  for (const source of sources.splice(0))
    rmSync(path.dirname(source.dir), { recursive: true, force: true });
});

const board = (extra: Partial<ContainerApp> = {}): ContainerApp => ({
  container: true,
  host: HOST,
  services: {
    api: {
      image: API,
      env: { BOARD_PUBLIC_URL: `https://${HOST}`, BOARD_PRICE: '$5' },
      secrets: ['BOARD_SIGNING_KEY'],
      database: { url: 'BOARD_DATABASE_URL', password: 'board__db__password' },
      files: { '/etc/board/config.toml': 'conf/api.toml' },
      volumes: ['/var/lib/board', '/var/cache/board'],
      publish: ['7400/udp', '8443:443/tcp'],
      health: { port: 8080, path: '/healthz' },
    },
    web: { image: WEB },
  },
  routes: [
    { header: { 'Content-Type': 'application/grpc*' }, to: 'api:8080', protocol: 'h2c' },
    { path: ['/api/*', '/live/*'], to: 'api:8080' },
    { to: 'web:3000' },
  ],
  ...extra,
});

type Making = {
  apps?: Suite['apps'];
  secrets?: Record<string, Record<string, string>>;
  files?: Record<string, string>;
  suite?: Partial<Suite>;
};

const source = async (made: Making = {}) => {
  const apps = made.apps ?? { board: board() };
  const result = await makeSource({
    serverKey: true,
    suite: {
      ...(Object.keys(apps).length > 0 ? { apps } : {}),
      ...made.suite,
    },
    secrets: made.secrets ?? ('board' in apps ? { board: { BOARD_SIGNING_KEY: KEY } } : {}),
    overrides: made.files ?? { 'files/board/conf/api.toml': 'level = "info"\n' },
  });
  sources.push(result);
  return result;
};

/**
 * The same server, given another commit. `makeSource` makes keys for each commit, so the server is given the key this one’s secrets are
 * encrypted to.
 */
const next = async (first: Source, made: Making = {}) => {
  const result = await source(made);
  copyFileSync(path.join(result.stateDir, 'age.key'), path.join(first.stateDir, 'age.key'));
  return { ...result, stateDir: first.stateDir };
};

const options = (made: Source, extra: Partial<ApplyOptions> = {}): ApplyOptions => ({
  from: made.dir,
  commit: 'a'.repeat(40),
  stateDir: made.stateDir,
  publishPorts: true,
  skipDns: true,
  restore: false,
  ...extra,
});
const second = (made: Source, extra: Partial<ApplyOptions> = {}) =>
  options(made, { commit: 'b'.repeat(40), ...extra });
const registry = () => fakeRegistry({ [NOTES]: { manifest: manifestOf() } }).registry;
const machine = (docker = new FakeDocker(), extra: Parameters<typeof fakeHost>[0] = {}) =>
  fakeHost({ docker, registry: registry(), ...extra });

const read = (made: Source, ...parts: string[]) =>
  readFileSync(path.join(made.stateDir, ...parts), 'utf8');
const state = (made: Source) => JSON.parse(read(made, 'state.json')) as State;
const secretFiles = (made: Source) => readdirSync(path.join(made.stateDir, 'secrets')).sort();
const caddyfile = (made: Source) => read(made, 'proxy', 'Caddyfile');
type Compose = {
  name: string;
  services: Record<
    string,
    {
      image: string;
      container_name: string;
      environment?: Record<string, string>;
      labels?: Record<string, string>;
      ports?: string[];
      volumes?: { type: string; source: string; target: string; read_only?: boolean }[];
      networks: string[];
    }
  >;
  volumes?: Record<string, unknown>;
};
const compose = (made: Source, commit = 'a'.repeat(40)) =>
  parse(read(made, 'releases', commit, 'apps', 'board', 'compose.yml')) as Compose;
const aliases = (docker: FakeDocker, container: string, network: string) => [
  ...(docker.containers.get(container)?.networks[network] ?? []),
];
const ids = (docker: FakeDocker, ...names: string[]) =>
  names.map((name) => docker.containers.get(name)?.id);

describe('a container app', () => {
  it('is one project of its services on a network of its own, each with what suite.yml gives it', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    expect(docker.containers.has('sv-app-board-api')).toBe(true);
    expect(docker.containers.has('sv-app-board-web')).toBe(true);
    const file = compose(made);
    expect(file.name).toBe('sovereign-app-board');
    expect(file.services.api).toMatchObject({
      image: expect.stringMatching(/board-api:2\.4\.1@sha256:[0-9a-f]{64}$/),
      container_name: 'sv-app-board-api',
      // As written: Compose reads `$$` as one dollar sign.
      environment: { BOARD_PUBLIC_URL: `https://${HOST}`, BOARD_PRICE: '$$5' },
      ports: ['7400:7400/udp', '8443:443/tcp'],
      networks: ['sv-net-app-board'],
    });
    expect(file.services.api?.volumes).toEqual([
      { type: 'volume', source: 'api-data-0', target: '/var/lib/board' },
      { type: 'volume', source: 'api-data-1', target: '/var/cache/board' },
      {
        type: 'bind',
        source: `${made.stateDir}/files/board/conf/api.toml`,
        target: '/etc/board/config.toml',
        read_only: true,
      },
    ]);
    expect(Object.keys(file.volumes ?? {})).toEqual(['api-data-0', 'api-data-1']);
    expect(file.services.api?.labels?.['io.github.sovereignfs.files']).toMatch(/^[0-9a-f]{64}$/);
    // A service that asks for nothing is given nothing.
    expect(file.services.web).toEqual({
      image: expect.stringContaining('board-web'),
      container_name: 'sv-app-board-web',
      restart: 'unless-stopped',
      networks: ['sv-net-app-board'],
      stop_grace_period: '30s',
    });
    expect(read(made, 'files', 'board', 'conf', 'api.toml')).toBe('level = "info"\n');
    expect(
      statSync(path.join(made.stateDir, 'files', 'board', 'conf', 'api.toml')).mode & 0o777,
    ).toBe(0o644);
    expect(state(made).apps.board).toEqual({
      kind: 'container',
      database: 'app_board',
      role: 'app_board',
      healthy: true,
    });
  });

  it('is given its secrets and its database from a file in secrets/ alone, which no release holds', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const password = read(made, 'secrets', 'role-app-board-password');
    const given = parse(read(made, 'secrets', 'app-board-env.yml')) as Compose;
    expect(given.services).toEqual({
      api: {
        environment: {
          // A value is written as Compose reads it, with `$$` for each dollar sign.
          BOARD_SIGNING_KEY: KEY.replaceAll('$', () => '$$'),
          BOARD_DATABASE_URL: `postgres://app_board:${password}@sv-database:5432/app_board?sslmode=disable`,
          board__db__password: password,
        },
      },
    });
    const up = docker.calls.find(
      (call) => call.args.includes('up') && call.args.includes('sovereign-app-board'),
    );
    expect(up?.args.filter((_, i) => up.args[i - 1] === '-f')).toEqual([
      expect.stringContaining(`releases/${'a'.repeat(40)}/apps/board/compose.yml`),
      path.join(made.stateDir, 'secrets', 'app-board-env.yml'),
    ]);
    const release = path.join(made.stateDir, 'releases', 'a'.repeat(40));
    for (const name of readdirSync(release, { recursive: true }).map(String)) {
      const file = path.join(release, name);
      if (!statSync(file).isFile()) continue;
      const text = readFileSync(file, 'utf8');
      expect(text, name).not.toContain(password);
      expect(text, name).not.toContain('a-signing-key');
    }
    const args = docker.calls.flatMap((call) => call.args).join('\n');
    expect(args).not.toContain(password);
    expect(args).not.toContain('a-signing-key');
    expect(docker.psql.join('\n')).toContain('CREATE DATABASE "app_board" OWNER "app_board"');
    expect(docker.psql.join('\n')).toContain('ALTER ROLE "app_board" CONNECTION LIMIT 12');
  });

  it('is put behind the proxy as its routes say, in their order, and a request none matches is answered 404', async () => {
    const made = await source();
    await apply(machine().host, options(made));
    expect(caddyfile(made)).toContain(
      [
        `${HOST} {`,
        '\t@route0 {',
        '\t\theader Content-Type application/grpc*',
        '\t}',
        '\t@route1 {',
        '\t\tpath /api/* /live/*',
        '\t}',
        '\troute {',
        '\t\treverse_proxy @route0 h2c://sv-app-board-api:8080',
        '\t\treverse_proxy @route1 sv-app-board-api:8080',
        '\t\treverse_proxy sv-app-board-web:3000',
        '\t}',
        '}',
      ].join('\n'),
    );
    const without = await source({
      apps: { board: board({ routes: [{ path: ['/api/*'], to: 'api:8080' }] }) },
    });
    await apply(machine().host, options(without));
    expect(caddyfile(without)).toContain(
      '\t\treverse_proxy @route0 sv-app-board-api:8080\n\t\trespond 404\n\t}\n}',
    );
  });

  it('with one service and no routes is sent every request, at its name under the domain', async () => {
    const made = await source({
      apps: { board: { container: true, services: { app: { image: WEB, port: 3000 } } } },
      secrets: {},
      files: {},
    });
    const { host, docker } = machine();
    await apply(host, options(made));
    expect(caddyfile(made)).toContain(
      'board.sovereign.local {\n\treverse_proxy sv-app-board-app:3000\n}',
    );
    // It asked for no database, so the database server is not on its network, and nothing secret was written for it.
    expect(docker.containers.get('sv-database')?.networks).not.toHaveProperty('sv-net-app-board');
    expect(secretFiles(made).filter((name) => name.includes('board'))).toEqual([]);
    expect(docker.psql.join('\n')).not.toContain('app_board');
  });

  it('reaches core and itself by name, and is reached by core, but its host is on no other app’s network', async () => {
    const made = await source({
      apps: { notes: { image: NOTES }, board: board() },
    });
    const { host, docker } = machine();
    await apply(host, options(made));
    expect(aliases(docker, 'sv-proxy', 'sv-net-app-board')).toEqual(
      expect.arrayContaining(['sovereign.local', 'notes.sovereign.local', HOST]),
    );
    expect(aliases(docker, 'sv-proxy', 'sv-net-core')).toContain(HOST);
    expect(aliases(docker, 'sv-proxy', 'sv-net-app-notes')).not.toContain(HOST);
    expect(docker.containers.get('sv-database')?.networks).toHaveProperty('sv-net-app-board');
    expect(docker.containers.get('sv-app-board-api')?.networks).not.toHaveProperty('sv-net-core');
    // Verified from a container on its own network, asking its own host; and asked of no one else.
    const asked = docker.calls.filter((call) => call.args[0] === 'run' && call.args.includes('-e'));
    const own = asked.find((call) => call.args.includes('sv-net-app-board'));
    expect(own?.args.slice(-1)).toEqual([`https://${HOST}`]);
    for (const call of asked.filter((one) => one !== own))
      expect(call.args).not.toContain(`https://${HOST}`);
  });

  it('asks the proxy for its health on the app’s network, and for one with none, whether it stays up', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const calls = docker.calls.map((call) => call.args.join(' '));
    expect(calls).toContain(
      'exec sv-proxy wget -q -O /dev/null -T 5 http://sv-app-board-api:8080/healthz',
    );
    expect(calls.some((call) => call.includes('.State.Status') && call.endsWith('board-web'))).toBe(
      true,
    );
    const proxied = calls.findIndex((call) => call.includes('caddy reload'));
    expect(calls.findIndex((call) => call.includes('healthz'))).toBeLessThan(proxied);
  });

  it.each([
    ['restarting', (d: FakeDocker) => d.restarting.add('sv-app-board-web'), 'web is restarting'],
    ['only just started', (d: FakeDocker) => d.fresh.add('sv-app-board-web'), 'has not stayed up'],
    [
      'unhealthy by its image’s check',
      (d: FakeDocker) => (d.imageHealth['sv-app-board-web'] = 'unhealthy'),
      'web is unhealthy',
    ],
    [
      'not answering its health',
      (d: FakeDocker) => d.unhealthy.add('board-api'),
      'api did not answer /healthz',
    ],
    ['not starting', (d: FakeDocker) => d.wontStart.add('sv-app-board-api'), 'exited with code 1'],
  ])(
    'fails, without stopping the others, when a service is %s, and is not put behind the proxy',
    async (_how, break_, said) => {
      const made = await source({ apps: { board: board(), notes: { image: NOTES } } });
      const docker = new FakeDocker();
      break_(docker);
      const { host, logs } = machine(docker);
      await expect(apply(host, options(made))).rejects.toThrow(Failed);
      expect(logs.join('\n')).toContain(said);
      expect(logs.join('\n')).toContain('notes is up');
      expect(caddyfile(made)).toContain('notes.sovereign.local');
      expect(caddyfile(made)).not.toContain(HOST);
    },
  );

  it('changes nothing on a second deployment', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const before = ids(docker, 'sv-app-board-api', 'sv-app-board-web', 'sv-proxy');
    const again = await apply(host, second(made));
    expect(again.changed).toBe(false);
    expect(ids(docker, 'sv-app-board-api', 'sv-app-board-web', 'sv-proxy')).toEqual(before);
    expect(before.every(Boolean)).toBe(true);
    expect(docker.clients.size).toBe(0);
  });

  it('makes a service anew when a file it mounts changes, and no other', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const [api, web] = ids(docker, 'sv-app-board-api', 'sv-app-board-web');
    const changed = await next(made, {
      files: { 'files/board/conf/api.toml': 'level = "debug"\n' },
    });
    const result = await apply(host, second(changed));
    expect(result.changed).toBe(true);
    expect(read(made, 'files', 'board', 'conf', 'api.toml')).toBe('level = "debug"\n');
    expect(docker.containers.get('sv-app-board-api')?.id).not.toBe(api);
    expect(docker.containers.get('sv-app-board-web')?.id).toBe(web);
  });

  it('keeps no file it no longer mounts, and removes a service that is gone', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const changed = await next(made, {
      apps: {
        board: {
          container: true,
          host: HOST,
          services: { api: { image: API, port: 8080, files: { '/etc/b.toml': 'conf' } } },
        },
      },
      secrets: {},
      files: { 'files/board/conf': 'a file where a folder was' },
    });
    const result = await apply(host, second(changed));
    expect(result.changed).toBe(true);
    expect(read(made, 'files', 'board', 'conf')).toBe('a file where a folder was');
    expect(docker.containers.has('sv-app-board-web')).toBe(false);
    expect(docker.containers.has('sv-app-board-api')).toBe(true);
    expect(secretFiles(made)).not.toContain('app-board-env.yml');
    expect(docker.containers.get('sv-database')?.networks).not.toHaveProperty('sv-net-app-board');
  });

  it('taken out of suite.yml loses its containers, network and files, and keeps its volumes, database and secrets', async () => {
    const made = await source({ apps: { board: board(), notes: { image: NOTES } } });
    const docker = new FakeDocker();
    docker.volumes['sovereign-app-board'] = ['sovereign-app-board_api-data-0'];
    const { host, logs } = machine(docker);
    await apply(host, options(made));
    const without = await next(made, { apps: { notes: { image: NOTES } } });
    await apply(host, second(without));
    expect([...docker.containers.keys()].filter((name) => name.includes('board'))).toEqual([]);
    expect(docker.containers.has('sv-app-notes')).toBe(true);
    expect(docker.networks.has('sv-net-app-board')).toBe(false);
    expect(existsSync(path.join(made.stateDir, 'files', 'board'))).toBe(false);
    expect(docker.volumes['sovereign-app-board']).toHaveLength(1);
    expect(docker.psql.join('\n')).not.toContain('DROP');
    expect(secretFiles(made)).toEqual(
      expect.arrayContaining(['app-board-env.yml', 'role-app-board-password']),
    );
    expect(caddyfile(made)).not.toContain(HOST);
    expect(logs.join('\n')).toContain('board is stopped and removed; its volumes');
    expect(Object.keys(state(made).apps)).toEqual(['notes']);
  });

  it('is found by its project, so one whose services are named like another app is not taken for it', async () => {
    // board’s service `x` runs in sv-app-board-x, which a name’s beginning would take for an app called board-x.
    const made = await source({
      apps: { board: { container: true, services: { x: { image: WEB, port: 80 } } } },
      secrets: {},
      files: {},
    });
    const { host, docker, logs } = machine();
    await apply(host, options(made));
    await apply(host, second(made));
    expect(docker.containers.has('sv-app-board-x')).toBe(true);
    expect(logs.join('\n')).not.toContain('is stopped');
  });

  it('purged loses its database, volumes, secrets and files, and an app whose name begins with its keeps its own', async () => {
    const two = {
      board: board(),
      'board-two': board({
        host: 'two.example.net',
        services: {
          api: { image: API, secrets: ['BOARD_SIGNING_KEY'], database: { url: 'U' } },
          web: { image: WEB },
        },
      }),
    };
    const secrets = {
      board: { BOARD_SIGNING_KEY: 'k1' },
      'board-two': { BOARD_SIGNING_KEY: 'k2' },
    };
    const made = await source({ apps: two, secrets });
    const docker = new FakeDocker();
    docker.volumes['sovereign-app-board'] = ['sovereign-app-board_api-data-0'];
    docker.volumes['sovereign-app-board-two'] = ['sovereign-app-board-two_api-data-0'];
    const { host, logs } = machine(docker);
    await apply(host, options(made));
    const purged = await next(made, {
      apps: { 'board-two': two['board-two'] },
      secrets: { 'board-two': secrets['board-two'] },
      files: {},
      suite: { purge: ['board'] },
    });
    await apply(host, second(purged));
    expect(docker.psql.join('\n')).toContain('DROP DATABASE IF EXISTS "app_board"');
    expect(docker.psql.join('\n')).not.toContain('DROP DATABASE IF EXISTS "app_board_two"');
    expect(docker.volumes['sovereign-app-board']).toEqual([]);
    expect(docker.volumes['sovereign-app-board-two']).toHaveLength(1);
    expect(secretFiles(made).filter((name) => name.includes('board'))).toEqual([
      'app-board-two-env.yml',
      'role-app-board-two-password',
    ]);
    expect(docker.containers.has('sv-app-board-two-api')).toBe(true);
    // The backup taken before the purge holds no volume, and says whose.
    expect(logs.join('\n')).toContain('does not hold the volumes of board, board-two');
  });

  it('that is now run elsewhere stops running here, and signs in as an external app', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const external = await next(made, {
      apps: {
        board: { external: true, name: 'Board', redirect: [`https://${HOST}/callback`] },
      },
      secrets: {},
      files: {},
    });
    await apply(host, second(external));
    expect([...docker.containers.keys()].filter((name) => name.includes('board'))).toEqual([]);
    expect(docker.networks.has('sv-net-app-board')).toBe(false);
    expect(docker.clients.has('board')).toBe(true);
    expect(secretFiles(made)).not.toContain('app-board-env.yml');
  });

  it('that was a hosted app has its client removed', async () => {
    const made = await source({ apps: { board: { image: NOTES } }, secrets: {}, files: {} });
    const { host, docker } = machine();
    await apply(host, options(made));
    expect(docker.clients.has('board')).toBe(true);
    const container = await next(made);
    await apply(host, second(container));
    expect(docker.clients.has('board')).toBe(false);
    expect(docker.containers.has('sv-app-board')).toBe(false);
    expect(docker.containers.has('sv-app-board-api')).toBe(true);
  });

  it('applies the operator’s override last', async () => {
    const made = await source({
      files: {
        'files/board/conf/api.toml': 'a',
        'overrides/compose/board.yml': 'services:\n  web:\n    command: [serve]\n',
      },
    });
    const { host, docker } = machine();
    await apply(host, options(made));
    const up = docker.calls.find(
      (call) => call.args.includes('up') && call.args.includes('sovereign-app-board'),
    );
    expect(up?.args.filter((_, i) => up.args[i - 1] === '-f').at(-1)).toContain(
      'overrides/compose/board.yml',
    );
  });

  it('publishes nothing in a run that publishes no port', async () => {
    const made = await source();
    await apply(machine().host, options(made, { publishPorts: false }));
    expect(compose(made).services.api?.ports).toBeUndefined();
  });

  it('is kept with the release, files and all, so a rollback has them', async () => {
    const made = await source();
    await apply(machine().host, options(made));
    expect(read(made, 'releases', 'a'.repeat(40), 'files', 'board', 'conf', 'api.toml')).toContain(
      'info',
    );
  });
});

describe('what sv apply refuses of a container app, changing nothing', () => {
  const refusedWith = async (made: Source, said: string, extra: Partial<ApplyOptions> = {}) => {
    const { host, docker } = machine();
    await expect(apply(host, options(made, extra))).rejects.toThrow(said);
    expect(docker.calls.filter((call) => call.args.includes('up'))).toEqual([]);
  };

  it('a listed secret with no value', async () => {
    await refusedWith(await source({ secrets: {} }), 'lists the secret BOARD_SIGNING_KEY');
  });

  it('a file that is named and not in the commit', async () => {
    await refusedWith(
      await source({ files: {} }),
      'files/board/conf/api.toml is not a file that is there',
    );
  });

  it('a restore of it alone', async () => {
    await refusedWith(await source(), 'restored only with the whole instance', {
      restoreFrom: '/nowhere',
      restoreScope: { all: false, core: false, apps: ['board'] },
    });
  });

  it('a host that does not resolve to the server', async () => {
    const made = await source();
    const { host } = machine(new FakeDocker(), {
      resolves: { 'sovereign.local': ['203.0.113.7'] },
    });
    await expect(apply(host, options(made, { skipDns: false }))).rejects.toThrow(
      `${HOST} does not resolve`,
    );
  });
});

describe('a container app and the rest of the server', () => {
  it('has no backup of its own, and its database is in the whole instance’s', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    docker.databases = ['app_board', 'core'];
    await expect(
      takeBackup(host, {
        stateDir: made.stateDir,
        recipients: made.suite.secrets.recipients,
        reason: 'manual',
        scope: { all: false, core: false, apps: ['board'] },
      }),
    ).rejects.toThrow(Refused);
    await takeBackup(host, {
      stateDir: made.stateDir,
      recipients: made.suite.secrets.recipients,
      reason: 'manual',
    });
    expect(
      docker.calls.some(
        (call) => call.args.includes('pg_dump') && call.args.at(-1) === 'app_board',
      ),
    ).toBe(true);
  });

  it('shows what every one of its services printed', async () => {
    const made = await source();
    const { host, docker } = machine();
    await apply(host, options(made));
    const out: string[] = [];
    const asked: string[] = [];
    await receive(
      {
        ...host,
        docker: async (args) => {
          if (args[0] !== 'logs') return docker.run(args);
          asked.push(args.at(-1) as string);
          return { code: 0, stdout: `said by ${args.at(-1)}\n`, stderr: '' };
        },
        follow: async () => 0,
      },
      {
        line: 'logs board 20',
        deployOnly: false,
        stateDir: made.stateDir,
        stdin: async () => Buffer.alloc(0),
        out: (text) => out.push(text),
      },
    );
    expect(asked).toEqual(['sv-app-board-api', 'sv-app-board-web']);
    expect(out.join('')).toBe(
      '--- sv-app-board-api ---\nsaid by sv-app-board-api\n--- sv-app-board-web ---\nsaid by sv-app-board-web\n',
    );
  });
});
