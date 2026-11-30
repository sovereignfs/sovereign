/**
 * `sv apply` running a container app, against the real Docker (operator-cli §12, item 18): two services next to core on a host of their
 * own, their paths divided, one of them over h2c, a mounted file, a secret, a database, a volume and a published port, then removed and
 * purged. The services run the test app's image with a command and a server given by `overrides/` and `files/`. It needs the same free
 * names as `apply.docker.test.ts`, plus those of its app and its port, and skips itself when any is taken. Run it with
 * `pnpm test:docker`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Registry } from '../registry.js';
import type { ContainerApp, Suite } from '../suite/types.js';
import { makeSource, type Source } from '../testing/source.js';
import { apply, type ApplyOptions } from './apply.js';
import { realHost } from './host.js';
import { containerCompose } from './render.js';
import type { State } from './state.js';

const docker = (...args: string[]) => spawnSync('docker', args, { encoding: 'utf8' });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const dockerUp = docker('version', '--format', '{{.Server.Version}}').status === 0;
const NAMES = ['sv-core', 'sv-proxy', 'sv-database', 'sv-app-board-api', 'sv-app-board-web'];
const NETWORKS = ['sv-net-core', 'sv-net-app-board'];
const VOLUMES = ['sovereign-data', 'sovereign-app-board_api-data-0'];
const taken =
  dockerUp &&
  (docker('ps', '-a', '--format', '{{.Names}}')
    .stdout.split('\n')
    .some((name) => NAMES.includes(name)) ||
    NETWORKS.some((network) => docker('network', 'inspect', network).status === 0) ||
    VOLUMES.some((volume) => docker('volume', 'inspect', volume).status === 0));
const runnable = dockerUp && !taken;

const DOMAIN = 'sv-test.sovereign.local';
/** A host outside the instance's domain. */
const HOST = 'board.sv-test.example';
const UDP = 47400;
/** Everything Compose, YAML or a shell might read as more than a value. */
const KEY = 'k$HOME ${PATH} $$ "double" \'single\' #hash: {x}\nsecond line';

const SERVER = `
import { createSocket } from 'node:dgram';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import http2 from 'node:http2';

const config = () => {
  try { return readFileSync('/etc/board/config.txt', 'utf8').trim(); } catch { return null; }
};
const answer = (who) => (request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ who, path: request.url, version: request.httpVersion, config: config() }));
};
if (process.argv[2] === 'api') {
  // HTTP/2 with no TLS, as a gRPC server speaks it, and plain HTTP beside it.
  http2.createServer(answer('api-h2c')).listen(8080);
  http.createServer(answer('api-http')).listen(8081);
  const echo = createSocket('udp4');
  echo.on('message', (message, from) => echo.send('echo ' + message, from.port, from.address));
  echo.bind(${UDP});
  if (!existsSync('/var/lib/board/first')) writeFileSync('/var/lib/board/first', String(Date.now()));
} else {
  http.createServer(answer('web')).listen(3000);
}
`;

const OVERRIDE = `services:
  api:
    command: [node, /srv/server.mjs, api]
    # Its volume is new and root's.
    user: root
  web:
    command: [node, /srv/server.mjs, web]
`;

const board = (routes?: ContainerApp['routes']): ContainerApp => ({
  container: true,
  host: HOST,
  services: {
    api: {
      image: 'ghcr.io/example/board-api:1',
      env: { BOARD_PRICE: '$5' },
      secrets: ['BOARD_SIGNING_KEY'],
      database: { url: 'BOARD_DATABASE_URL', password: 'board__db__password' },
      files: { '/srv/server.mjs': 'server.mjs', '/etc/board/config.txt': 'conf/config.txt' },
      volumes: ['/var/lib/board'],
      publish: [`${UDP}/udp`],
      health: { port: 8081, path: '/healthz' },
    },
    web: { image: 'ghcr.io/example/board-web:1', files: { '/srv/server.mjs': 'server.mjs' } },
  },
  routes: routes ?? [
    { header: { 'Content-Type': 'application/grpc*' }, to: 'api:8080', protocol: 'h2c' },
    { path: ['/api/*'], to: 'api:8081' },
    { to: 'web:3000' },
  ],
});

function teardown() {
  for (const project of [
    'sovereign-core',
    'sovereign-proxy',
    'sovereign-database',
    'sovereign-app-board',
  ])
    docker('compose', '--project-name', project, 'down', '--volumes', '--remove-orphans');
  docker('rm', '--force', ...NAMES);
  docker('volume', 'rm', '--force', ...VOLUMES);
  for (const network of NETWORKS) docker('network', 'rm', network);
}

describe.skipIf(!runnable)('sv apply running a container app against the real Docker', () => {
  let coreImage: string;
  let appImage: string;
  let first: Source;
  let kept: string;
  const logs: string[] = [];

  const resolve = (ref: string) =>
    ref.startsWith('ghcr.io/')
      ? Promise.resolve(`sha256:${'1'.repeat(64)}`)
      : new Registry().digest(ref);
  const source = (apps: Suite['apps'], config = 'one', extra: Partial<Suite> = {}) =>
    makeSource({
      serverKey: true,
      resolve,
      suite: { domain: DOMAIN, tls: { mode: 'internal' }, ...(apps ? { apps } : {}), ...extra },
      ...(apps ? { secrets: { board: { BOARD_SIGNING_KEY: KEY } } } : {}),
      overrides: apps
        ? {
            'files/board/server.mjs': SERVER,
            'files/board/conf/config.txt': `${config}\n`,
            'overrides/compose/board.yml': OVERRIDE,
          }
        : {},
    });
  /** Applies another commit to the same server, which is given the key that commit's secrets are encrypted to. */
  const deploy = async (from: Source, commit: string) => {
    if (from.stateDir !== first.stateDir)
      copyFileSync(path.join(from.stateDir, 'age.key'), path.join(first.stateDir, 'age.key'));
    const options: ApplyOptions = {
      from: from.dir,
      commit: commit.repeat(40),
      stateDir: first.stateDir,
      publishPorts: false,
      skipDns: true,
      restore: false,
      imageOverrides: {
        core: coreImage,
        cli: appImage,
        containers: { board: { api: appImage, web: appImage } },
      },
    };
    return apply({ ...realHost((line) => logs.push(line)) }, options);
  };
  const state = () =>
    JSON.parse(readFileSync(path.join(first.stateDir, 'state.json'), 'utf8')) as State;
  const ids = (...names: string[]) =>
    names
      .map(
        (name) =>
          `${name} ${docker('inspect', '--format', '{{.Id}} {{.State.StartedAt}} {{.State.Running}}', name).stdout.trim()}`,
      )
      .join('\n');
  const inContainer = (name: string, script: string) => {
    const done = docker('exec', name, 'node', '-e', script);
    expect(done.status, done.stderr).toBe(0);
    return done.stdout;
  };
  /** Asks the app by its public name from a container on its network, trusting the proxy's own authority. */
  const ask = <T>(script: string): T => {
    const done = docker(
      'run',
      '--rm',
      '--network',
      'sv-net-app-board',
      '--volume',
      `${first.stateDir}/pki/root.crt:/ca.crt:ro`,
      '--env',
      'NODE_EXTRA_CA_CERTS=/ca.crt',
      '--entrypoint',
      'node',
      appImage,
      '-e',
      script,
    );
    expect(done.status, done.stderr).toBe(0);
    return JSON.parse(done.stdout) as T;
  };
  const get = (url: string) =>
    ask<{ status: number; body: string }>(
      `fetch('${url}').then(async (r) => console.log(JSON.stringify({ status: r.status, body: await r.text() })))`,
    );
  const psql = (sql: string) =>
    docker(
      'exec',
      'sv-database',
      'psql',
      '-U',
      'sovereign',
      '-d',
      'postgres',
      '-t',
      '-A',
      '-c',
      sql,
    ).stdout.trim();
  const volume = () => docker('volume', 'inspect', 'sovereign-app-board_api-data-0').status === 0;

  beforeAll(async () => {
    coreImage = process.env.SV_TEST_CORE_IMAGE ?? 'sv-test-core:local';
    if (!process.env.SV_TEST_CORE_IMAGE)
      execFileSync('docker', ['build', '--tag', coreImage, root], { stdio: 'inherit' });
    appImage = 'sv-test-app:local';
    execFileSync('docker', ['build', '--tag', appImage, path.join(root, 'tools/cli/test-app')], {
      stdio: 'inherit',
    });
    first = await source({ board: board() });
  });
  afterAll(() => {
    if (process.env.SV_KEEP) return;
    teardown();
    if (first) rmSync(path.dirname(first.dir), { recursive: true, force: true });
  });

  it('brings up its two services next to core, each healthy', async () => {
    const done = await deploy(first, 'a');
    expect(done.changed).toBe(true);
    for (const line of ids('sv-core', 'sv-app-board-api', 'sv-app-board-web').split('\n'))
      expect(line.endsWith('true'), line).toBe(true);
    expect(state().apps.board).toMatchObject({ kind: 'container', healthy: true });
    kept = inContainer(
      'sv-app-board-api',
      "process.stdout.write(require('node:fs').readFileSync('/var/lib/board/first', 'utf8'))",
    );
    expect(kept).toMatch(/^\d+$/);
  });

  it('answers on its own host, its paths divided between the services, one of them over h2c', () => {
    expect(JSON.parse(get(`https://${HOST}/`).body)).toMatchObject({ who: 'web' });
    expect(JSON.parse(get(`https://${HOST}/api/items`).body)).toMatchObject({
      who: 'api-http',
      path: '/api/items',
      config: 'one',
    });
    const grpc = ask<{ status: number; body: string }>(`
      const session = require('node:http2').connect('https://${HOST}');
      const stream = session.request({ ':method': 'POST', ':path': '/board.Service/Call', 'content-type': 'application/grpc+proto' });
      let status; let body = '';
      stream.on('response', (headers) => (status = headers[':status']));
      stream.setEncoding('utf8').on('data', (data) => (body += data));
      stream.on('end', () => { session.close(); console.log(JSON.stringify({ status, body })); });
      stream.end();
    `);
    expect(grpc.status).toBe(200);
    expect(JSON.parse(grpc.body)).toMatchObject({ who: 'api-h2c', version: '2.0' });
  });

  it('is reached by core by its host, and reaches core by name', () => {
    const fromCore = docker(
      'exec',
      'sv-core',
      'node',
      '-e',
      `fetch('https://${HOST}/').then((r) => console.log(r.status))`,
    );
    expect(fromCore.stdout.trim(), fromCore.stderr).toBe('200');
    expect(get(`https://${DOMAIN}/.well-known/openid-configuration`).status).toBe(200);
  });

  it('is given each value as it was written, and a database that its address and password open', () => {
    const env = JSON.parse(
      inContainer(
        'sv-app-board-api',
        'process.stdout.write(JSON.stringify([process.env.BOARD_SIGNING_KEY, process.env.BOARD_PRICE, process.env.BOARD_DATABASE_URL, process.env.board__db__password]))',
      ),
    ) as string[];
    const [key, price, url = '', password = ''] = env;
    expect(key).toBe(KEY);
    expect(price).toBe('$5');
    expect(url).toBe(`postgres://app_board:${password}@sv-database:5432/app_board?sslmode=disable`);
    const opened = docker(
      'exec',
      'sv-database',
      'psql',
      url,
      '-t',
      '-A',
      '-c',
      'SELECT current_user',
    );
    expect(opened.stdout.trim(), opened.stderr).toBe('app_board');
    inContainer(
      'sv-app-board-api',
      "require('node:net').connect(5432, 'sv-database').on('connect', () => process.exit(0)).on('error', () => process.exit(1))",
    );
    // The service that asked for nothing was given nothing.
    expect(
      inContainer(
        'sv-app-board-web',
        'process.stdout.write(String(process.env.BOARD_DATABASE_URL))',
      ),
    ).toBe('undefined');
  });

  it('changes nothing the second time', async () => {
    const before = ids(
      'sv-database',
      'sv-proxy',
      'sv-core',
      'sv-app-board-api',
      'sv-app-board-web',
    );
    const done = await deploy(first, 'b');
    expect(done.changed).toBe(false);
    expect(ids('sv-database', 'sv-proxy', 'sv-core', 'sv-app-board-api', 'sv-app-board-web')).toBe(
      before,
    );
  });

  it('makes the service anew whose file changed, keeps its volume, and leaves the other', async () => {
    const [api, web] = [ids('sv-app-board-api'), ids('sv-app-board-web')];
    const done = await deploy(await source({ board: board() }, 'two'), 'c');
    expect(done.changed).toBe(true);
    expect(ids('sv-app-board-api')).not.toBe(api);
    expect(ids('sv-app-board-web')).toBe(web);
    expect(JSON.parse(get(`https://${HOST}/api/items`).body)).toMatchObject({ config: 'two' });
    expect(
      inContainer(
        'sv-app-board-api',
        "process.stdout.write(require('node:fs').readFileSync('/var/lib/board/first', 'utf8'))",
      ),
    ).toBe(kept);
  });

  it('answers 404 to a request none of its routes matches', async () => {
    const only = board([{ path: ['/api/*'], to: 'api:8081' }]);
    await deploy(await source({ board: only }, 'two'), 'd');
    expect(get(`https://${HOST}/api/items`).status).toBe(200);
    expect(get(`https://${HOST}/elsewhere`).status).toBe(404);
  });

  it('publishes the port it lists, on the server, over UDP', async () => {
    // The deployments above publish nothing, since this machine may have the proxy's ports taken: the app's own file, as a server's
    // deployment renders it, is brought up here.
    const file = path.join(first.stateDir, 'published.yml');
    writeFileSync(
      file,
      containerCompose({
        name: 'board',
        app: board(),
        images: { api: appImage, web: appImage },
        stateDir: first.stateDir,
        publishPorts: true,
        fileDigests: {},
      }),
    );
    const up = docker(
      'compose',
      '--project-name',
      'sovereign-app-board',
      '-f',
      file,
      '-f',
      path.join(first.stateDir, 'secrets', 'app-board-env.yml'),
      '-f',
      path.join(first.stateDir, 'releases', 'd'.repeat(40), 'overrides', 'compose', 'board.yml'),
      'up',
      '--detach',
    );
    expect(up.status, up.stderr).toBe(0);
    const reply = await new Promise<string>((done, failed) => {
      const socket = createSocket('udp4');
      const again = setInterval(() => socket.send('ping', UDP, '127.0.0.1'), 500);
      const late = setTimeout(() => end(() => failed(new Error('no reply'))), 20_000);
      const end = (then: () => void) => {
        clearInterval(again);
        clearTimeout(late);
        socket.close();
        then();
      };
      socket.once('message', (message) => end(() => done(message.toString())));
    });
    expect(reply).toBe('echo ping');
  });

  it('taken out of suite.yml loses its containers and network, and keeps its volume and database', async () => {
    await deploy(await source(undefined), 'e');
    expect(docker('inspect', 'sv-app-board-api').status).not.toBe(0);
    expect(docker('inspect', 'sv-app-board-web').status).not.toBe(0);
    expect(docker('network', 'inspect', 'sv-net-app-board').status).not.toBe(0);
    expect(volume()).toBe(true);
    expect(psql("SELECT 1 FROM pg_database WHERE datname = 'app_board'")).toBe('1');
  });

  it('purged loses its volume and database, after a backup that says what it left out', async () => {
    await deploy(await source(undefined, 'one', { purge: ['board'] }), 'f');
    expect(volume()).toBe(false);
    expect(psql("SELECT 1 FROM pg_database WHERE datname = 'app_board'")).toBe('');
    expect(logs.join('\n')).toContain('does not hold the volumes of board');
  });
});
