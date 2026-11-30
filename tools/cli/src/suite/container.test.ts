import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { containerRepositoryProblems, parsePublish, targetOf } from './container.js';
import { connectionBudget } from './connections.js';
import { isFilesPath } from './files.js';
import { lockProblems, refreshedLock, wantedImages } from './lock.js';
import { suiteProblems } from './rules.js';
import { schemaProblems } from './schema.js';
import type { ContainerApp, Service, Suite } from './types.js';

const suite = (apps: Suite['apps'], extra: Partial<Suite> = {}): Suite => ({
  schema: 1,
  domain: 'sovereign.local',
  core: { version: '0.119.0' },
  database: { version: '18' },
  server: { host: '203.0.113.7' },
  secrets: { recipients: ['age1zvkyg2lqzraa2lnjvqej32nkuu0ues2s82hzrye869xeexvn73equnujwj'] },
  apps,
  ...extra,
});

const service = (extra: Partial<Service> = {}): Service => ({
  image: 'ghcr.io/example/board:2.4.1',
  ...extra,
});

/** A container app of two services, divided by path: what the rules are then broken in. */
const board = (extra: Partial<ContainerApp> = {}): ContainerApp => ({
  container: true,
  services: { api: service(), web: service() },
  routes: [{ path: ['/api/*'], to: 'api:8080' }, { to: 'web:3000' }],
  ...extra,
});

/** What is refused of a suite, after checking that its shape passes the schema: so that each rule tested is one the schema cannot say. */
function refused(value: Suite): string[] {
  expect(schemaProblems('suite', value)).toEqual([]);
  return suiteProblems(value).map((problem) => `${problem.at}: ${problem.message}`);
}

describe('a container app that is as it should be', () => {
  it('has nothing refused of it', () => {
    expect(refused(suite({ board: board() }))).toEqual([]);
  });

  it('may be one service with a port and no routes', () => {
    expect(
      refused(suite({ board: { container: true, services: { app: service({ port: 80 }) } } })),
    ).toEqual([]);
  });

  it('reads a route’s target and a published port as written', () => {
    expect(targetOf('api:8080')).toEqual({ service: 'api', port: 8080 });
    expect(parsePublish('7400/udp')).toEqual({ server: 7400, container: 7400, protocol: 'udp' });
    expect(parsePublish('8443:443/tcp')).toEqual({ server: 8443, container: 443, protocol: 'tcp' });
  });
});

describe('the rules of a container app a schema cannot say (contracts/suite.md §1.7)', () => {
  it('needs routes for several services', () => {
    expect(
      refused(
        suite({
          board: { container: true, services: { api: service(), web: service({ port: 80 }) } },
        }),
      ),
    ).toEqual([expect.stringContaining('apps.board.routes: are needed')]);
  });

  it('needs a port of the one service of an app with no routes', () => {
    expect(refused(suite({ board: { container: true, services: { app: service() } } }))).toEqual([
      expect.stringContaining('apps.board.services.app.port: is needed'),
    ]);
  });

  it('refuses a port in an app with routes', () => {
    expect(
      refused(
        suite({ board: board({ services: { api: service({ port: 80 }), web: service() } }) }),
      ),
    ).toEqual([expect.stringContaining('apps.board.services.api.port: cannot be set')]);
  });

  it('refuses a route that takes everything before another', () => {
    expect(
      refused(
        suite({ board: board({ routes: [{ to: 'web:3000' }, { path: ['/a'], to: 'api:80' }] }) }),
      ),
    ).toEqual([expect.stringContaining('apps.board.routes.0: takes every request')]);
  });

  it('refuses a route to a service the app has not, and to a number that is no port', () => {
    expect(refused(suite({ board: board({ routes: [{ to: 'worker:80' }] }) }))).toEqual([
      expect.stringContaining('names worker, which is not a service of board'),
    ]);
    expect(refused(suite({ board: board({ routes: [{ to: 'web:70000' }] }) }))).toEqual([
      expect.stringContaining('70000 is not a port'),
    ]);
    // A name an object has of its own is no service.
    expect(refused(suite({ board: board({ routes: [{ to: 'constructor:80' }] }) }))).toEqual([
      expect.stringContaining('names constructor'),
    ]);
  });

  it.each([
    ['core’s own', { board: board({ host: 'sovereign.local' }) }, 'core'],
    [
      'a hosted app’s',
      { notes: { image: 'x/notes:1' }, board: board({ host: 'notes.sovereign.local' }) },
      'notes',
    ],
    [
      'another container app’s',
      { board: board({ host: 'b.example.net' }), plan: board({ host: 'b.example.net' }) },
      'board',
    ],
    [
      'the one another takes by its name',
      { board: board(), plan: board({ host: 'board.sovereign.local' }) },
      'board',
    ],
  ] as const)('refuses a host that is %s', (_what, apps, other) => {
    expect(refused(suite(apps as Suite['apps']))).toEqual([
      expect.stringContaining(`has the same address as ${other}`),
    ]);
  });

  it('lets an external app have its addresses on a container app’s host, since it runs no server of its own here', () => {
    expect(
      refused(
        suite({
          board: board({ host: 'b.example.net' }),
          'board-signin': {
            external: true,
            name: 'Board',
            redirect: ['https://b.example.net/callback'],
          },
        }),
      ),
    ).toEqual([]);
  });

  it('refuses two containers with one name', () => {
    expect(refused(suite({ 'board-api': { image: 'x/a:1' }, board: board() }))).toEqual([
      expect.stringContaining('sv-app-board-api, as board-api does'),
    ]);
    const one = (name: string): ContainerApp => ({
      container: true,
      services: { [name]: service({ port: 80 }) },
    });
    expect(refused(suite({ 'aa-b': one('c'), aa: one('b-c') }))).toEqual([
      expect.stringContaining('sv-app-aa-b-c'),
    ]);
  });

  it('refuses a container name too long to be looked up', () => {
    const name = 'a'.repeat(30);
    const long = (length: number): ContainerApp => ({
      container: true,
      services: { ['s'.repeat(length)]: service({ port: 80 }) },
    });
    // sv-app-<30>-<n> is 38 + n characters.
    expect(refused(suite({ [name]: long(25) }))).toEqual([]);
    expect(refused(suite({ [name]: long(26) }))).toEqual([
      expect.stringContaining('longer than the 63 characters'),
    ]);
  });

  const publishing = (publish: string[], extra: Partial<Suite> = {}) =>
    refused(
      suite({ board: board({ services: { api: service({ publish }), web: service() } }) }, extra),
    );

  it.each(['80/tcp', '443/tcp', '443/udp', '80:8080/tcp'])(
    'refuses to publish %s, which is the proxy’s',
    (publish) => {
      expect(publishing([publish])).toEqual([expect.stringContaining('only the proxy publishes')]);
    },
  );

  it('refuses the port SSH uses over TCP, and not over UDP', () => {
    expect(publishing(['22/tcp'])).toEqual([expect.stringContaining('SSH uses')]);
    expect(publishing(['22/udp'])).toEqual([]);
    const moved = { server: { host: 'h.sovereign.local', port: 2222 } };
    expect(publishing(['2222/tcp'], moved)).toEqual([expect.stringContaining('SSH uses')]);
    expect(publishing(['22/tcp'], moved)).toEqual([]);
  });

  it('refuses Mailpit’s port on an instance that runs it, and no other', () => {
    expect(publishing(['8025/tcp'], { environment: 'staging' })).toEqual([
      expect.stringContaining('Mailpit'),
    ]);
    expect(publishing(['8025/tcp'])).toEqual([]);
  });

  it('refuses a number that is no port, on either side', () => {
    for (const publish of ['70000/udp', '7400:70000/udp'])
      expect(publishing([publish])).toEqual([
        expect.stringContaining('not of ports from 1 to 65535'),
      ]);
  });

  it('refuses a port two services publish over one protocol, in one app or two', () => {
    expect(
      refused(
        suite({
          board: board({
            services: {
              api: service({ publish: ['7400/udp'] }),
              web: service({ publish: ['7400:80/udp'] }),
            },
          }),
        }),
      ),
    ).toEqual([expect.stringContaining('board’s api publishes')]);
    expect(publishing(['7400/udp', '7400/tcp'])).toEqual([]);
    const one = (publish: string): ContainerApp => ({
      container: true,
      services: { app: service({ port: 80, publish: [publish] }) },
    });
    expect(refused(suite({ a1: one('7400/udp'), b1: one('7400/udp') }))).toEqual([
      expect.stringContaining('a1’s app publishes'),
    ]);
  });

  const api = (extra: Partial<Service>) =>
    refused(suite({ board: board({ services: { api: service(extra), web: service() } }) }));

  it('gives a variable of a service from one place', () => {
    expect(api({ env: { A: '1' }, secrets: ['A'] })).toEqual([
      expect.stringContaining('services.api.secrets: A is also given by env'),
    ]);
    expect(api({ env: { U: '' }, database: { url: 'U' } })).toEqual([
      expect.stringContaining('U is also given by env'),
    ]);
    expect(api({ secrets: ['P'], database: { password: 'P' } })).toEqual([
      expect.stringContaining('P is also given by secrets'),
    ]);
    expect(api({ database: { user: 'X', name: 'X' } })).toEqual([
      expect.stringContaining('X is also given by database'),
    ]);
  });

  it('lets several services list one secret, and give one name different values', () => {
    expect(
      refused(
        suite({
          board: board({
            services: {
              api: service({ secrets: ['SHARED'], env: { MODE: 'api' } }),
              web: service({ secrets: ['SHARED'], env: { MODE: 'web' } }),
            },
          }),
        }),
      ),
    ).toEqual([]);
  });

  it('refuses a value in env that looks like a secret', () => {
    expect(api({ env: { REMOTE: 'postgres://u:pw@db/board' } })).toEqual([
      expect.stringContaining('services.api.env.REMOTE: looks like a secret'),
    ]);
  });

  it('says in words that a name that ends as a secret does may only be empty in env', () => {
    const value = suite({
      board: board({
        services: { api: service({ env: { BOARD_TOKEN: 'x' } }), web: service() },
      }),
    });
    expect(schemaProblems('suite', value).map((p) => p.message)).toContain(
      'is a secret by its name, so in env it may only be empty; list it under secrets and set it with sv secret set',
    );
  });
});

describe('a container app and the files around suite.yml', () => {
  const made: string[] = [];
  afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  const repository = (files: Record<string, string>) => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'sv-files-'));
    made.push(root);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      writeFileSync(path.join(root, name), text);
    }
    return root;
  };
  const value = suite({
    board: board({
      services: {
        api: service({ secrets: ['KEY_A'], files: { '/etc/a.toml': 'conf/a.toml' } }),
        web: service(),
      },
    }),
  });
  const messages = (root: string, secrets: Record<string, Record<string, string>>) =>
    containerRepositoryProblems(root, value, secrets).map((p) => `${p.at}: ${p.message}`);

  it('is whole when each file is there and each listed secret has a value', () => {
    const root = repository({ 'files/board/conf/a.toml': 'a' });
    expect(messages(root, { board: { KEY_A: 'cipher' } })).toEqual([]);
  });

  it('is refused for a secret with no value, a value no service lists, and a file that is not there', () => {
    const root = repository({ 'files/other/conf/a.toml': 'a' });
    expect(messages(root, { board: { OLD: 'cipher' } })).toEqual([
      expect.stringContaining('lists the secret KEY_A, which has no value'),
      expect.stringContaining('secrets.age.yml.board.OLD: is not listed'),
      expect.stringContaining('files/board/conf/a.toml is not a file that is there'),
    ]);
  });

  it('follows no link to a file, whether the file or a folder on the way is one', () => {
    const root = repository({ 'elsewhere/a.toml': 'a' });
    mkdirSync(path.join(root, 'files/board/conf'), { recursive: true });
    symlinkSync(path.join(root, 'elsewhere/a.toml'), path.join(root, 'files/board/conf/a.toml'));
    expect(messages(root, { board: { KEY_A: 'c' } })).toHaveLength(1);
    const linked = repository({ 'elsewhere/a.toml': 'a' });
    mkdirSync(path.join(linked, 'files/board'), { recursive: true });
    symlinkSync(path.join(linked, 'elsewhere'), path.join(linked, 'files/board/conf'));
    expect(messages(linked, { board: { KEY_A: 'c' } })).toHaveLength(1);
  });

  it('refuses a folder where a file is wanted', () => {
    const root = repository({ 'files/board/conf/a.toml/inside': 'a' });
    expect(messages(root, { board: { KEY_A: 'c' } })).toHaveLength(1);
  });

  it.each([
    ['files/board/a.toml', true],
    ['files/board/conf.d/a-b_c.yml', true],
    ['files/a.toml', false],
    ['files/board', false],
    ['files/Board/a', false],
    ['files/board/a b', false],
    ['files/board/../suite.yml', false],
    ['files/board/x/./a', false],
    ['files/board//a', false],
    ['overrides/board/a', false],
  ])('knows whether %s is a name a configuration file may have', (name, ok) => {
    expect(isFilesPath(name)).toBe(ok);
  });
});

describe('the lock of a container app', () => {
  const digestOf = async (ref: string) =>
    `sha256:${Buffer.from(ref).toString('hex').padEnd(64, '0').slice(0, 64)}`;

  it('pins each service’s image, and leaves what is pinned alone', async () => {
    const two = suite({
      board: board({
        services: {
          api: service({ image: 'x/api:1' }),
          web: service({ image: 'x/web:1' }),
        },
      }),
    });
    const first = await refreshedLock(two, undefined, digestOf);
    expect(first.containers).toEqual({
      board: {
        api: { ref: 'x/api:1', digest: await digestOf('x/api:1') },
        web: { ref: 'x/web:1', digest: await digestOf('x/web:1') },
      },
    });
    expect(first.apps).toBeUndefined();
    expect(schemaProblems('lock', first)).toEqual([]);
    expect(lockProblems(two, first)).toEqual([]);
    const asked: string[] = [];
    const again = await refreshedLock(two, first, async (ref) => (asked.push(ref), 'sha256:x'));
    expect(asked).toEqual([]);
    expect(again).toEqual(first);
  });

  it('says what differs: a service not locked, one with another image, and one that is gone', async () => {
    const lock = await refreshedLock(
      suite({
        board: board({
          services: { api: service({ image: 'x/api:1' }), old: service({ image: 'x/old:1' }) },
        }),
      }),
      undefined,
      digestOf,
    );
    const now = suite({
      board: board({
        services: { api: service({ image: 'x/api:2' }), web: service({ image: 'x/web:1' }) },
      }),
    });
    expect(lockProblems(now, lock).map((p) => p.at)).toEqual([
      'containers.board.api',
      'containers.board.web',
      'containers.board.old',
    ]);
    expect(lockProblems(suite({}), lock).map((p) => p.at)).toEqual([
      'containers.board.api',
      'containers.board.old',
    ]);
  });

  it('says nothing of containers where there are none, so such a repository locks as it did', async () => {
    const plain = suite({ notes: { image: 'ghcr.io/e/notes:1' } });
    expect(wantedImages(plain)).not.toHaveProperty('containers');
    const lock = await refreshedLock(plain, undefined, digestOf);
    expect(lock).not.toHaveProperty('containers');
  });
});

describe('the connections a container app’s database takes', () => {
  const asking = (extra: Partial<ContainerApp> = {}) =>
    board({
      services: { api: service({ database: { url: 'U' } }), web: service() },
      ...extra,
    });

  it('are counted when a service asks for one, by the app’s own pool, and never through the pooler', () => {
    const value = suite(
      { board: asking({ connections: 4 }), plain: board({ host: 'p.sovereign.local' }) },
      { database: { version: '18', pooler: {} } },
    );
    const budget = connectionBudget(
      value,
      () => false,
      () => true,
    );
    expect(budget.roles).toEqual([
      { name: 'core', limit: 12 },
      { name: 'board', limit: 6 },
    ]);
    expect(budget.clients?.used).toBe(0);
  });
});
