import { createHash } from 'node:crypto';
import { chmod, lstat, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Failed } from '../errors.js';
import { appRoleLimit } from '../suite/connections.js';
import { containerHost, usesDatabase } from '../suite/container.js';
import type { ContainerApp, Digest } from '../suite/types.js';
import {
  composeUp,
  ensureDatabase,
  ensureNetwork,
  ensureOnNetwork,
  leaveNetwork,
  projectContainers,
  removeClient,
} from './docker.js';
import type { Host } from './host.js';
import { CONTAINER, NETWORK, PROJECT } from './names.js';
import { byDigest, containerCompose, containerSecretsCompose, containerSite } from './render.js';
import { appDatabaseOf } from './scope.js';
import { layout } from './state.js';
import type { AppResult, AppRun } from './apps.js';

/** How long a service with no health check of the operator's has to have run before it is taken to be up. */
export const STABLE_MS = 10_000;
const ATTEMPTS = 60;
const WAIT_MS = 2000;

/** The file in `secrets/` that gives a container app's services their secrets and their database. */
export const containerSecretsFile = (name: string) => `app-${name}-env.yml`;

/** The folder the files a container app mounts are copied to, which stays where it is between deployments. */
export const containerFilesDir = (stateDir: string, name: string) =>
  path.join(layout(stateDir).files, name);

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

/** Every file under `dir`, relative to it. */
async function filesUnder(dir: string, at = ''): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(path.join(dir, at), { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const found: string[] = [];
  for (const entry of entries) {
    const relative = at === '' ? entry.name : `${at}/${entry.name}`;
    if (entry.isDirectory()) found.push(...(await filesUnder(dir, relative)));
    else found.push(relative);
  }
  return found;
}

/**
 * Makes `<state>/files/<app>/` hold the files the app's services mount, as the commit has them, and no other (operator-cli §6.4.7). A
 * file that is already right is left alone, and one that is not is replaced whole. Each is readable by whatever user a container runs
 * as. Returns a digest of what each service mounts, by service, which its container is labelled with.
 */
export async function copyContainerFiles(
  from: string,
  stateDir: string,
  name: string,
  app: ContainerApp,
): Promise<Record<string, string>> {
  const target = containerFilesDir(stateDir, name);
  const wanted = new Set(
    Object.values(app.services).flatMap((service) => Object.values(service.files ?? {})),
  );
  for (const held of await filesUnder(target)) {
    if (!wanted.has(held)) await rm(path.join(target, held), { force: true });
  }
  const digests: Record<string, string> = {};
  const hashes = new Map<string, string>();
  for (const source of wanted) {
    const data = await readFile(path.join(from, 'files', name, source));
    hashes.set(source, sha256(data));
    const file = path.join(target, source);
    // Each folder on the way is one anything may be read through; a file that stood where a folder is wanted gives way.
    let folder = layout(stateDir).files;
    for (const part of ['', name, ...source.split('/').slice(0, -1)]) {
      folder = path.join(folder, part);
      const there = await lstat(folder).catch(() => undefined);
      if (there && !there.isDirectory()) await rm(folder, { force: true });
      await mkdir(folder, { recursive: true, mode: 0o755 });
      await chmod(folder, 0o755);
    }
    const there = await lstat(file).catch(() => undefined);
    if (there?.isFile() && (await readFile(file)).equals(data)) {
      await chmod(file, 0o644);
      continue;
    }
    // A folder left where a file is wanted, which Docker makes when a mounted file is missing.
    if (there && !there.isFile()) await rm(file, { recursive: true, force: true });
    const temporary = `${file}.writing`;
    await writeFile(temporary, data);
    await chmod(temporary, 0o644);
    await rename(temporary, file);
  }
  for (const [service, definition] of Object.entries(app.services)) {
    const mounted = Object.entries(definition.files ?? {}).sort(([a], [b]) => a.localeCompare(b));
    if (mounted.length > 0)
      digests[service] = sha256(
        JSON.stringify(mounted.map(([at, source]) => [at, source, hashes.get(source)])),
      );
  }
  return digests;
}

/**
 * Whether a service is up (operator-cli §6.4.7): by its `health`, asked by the proxy on the app's network; without one, when its
 * container has run for a while without restarting and, if its image has a health check, Docker calls it healthy. Returns why not.
 */
async function notUp(
  host: Host,
  name: string,
  service: string,
  health: { port: number; path: string } | undefined,
): Promise<string | undefined> {
  const container = CONTAINER.service(name, service);
  if (health) {
    const asked = await host.docker([
      'exec',
      CONTAINER.proxy,
      'wget',
      '-q',
      '-O',
      '/dev/null',
      '-T',
      '5',
      `http://${container}:${health.port}${health.path}`,
    ]);
    if (asked.code === 0) return undefined;
    const said = (asked.stderr || asked.stdout).trim().split('\n').pop() ?? '';
    return `did not answer ${health.path} on port ${health.port}${said ? ` (${said})` : ''}`;
  }
  const inspected = await host.docker([
    'inspect',
    '--format',
    '{{.State.Status}} {{.State.StartedAt}} {{if .State.Health}}{{.State.Health.Status}}{{end}}',
    container,
  ]);
  if (inspected.code !== 0) return 'has no container';
  const [status, startedAt = '', check] = inspected.stdout.trim().split(' ');
  if (status !== 'running') return `is ${status}`;
  if (check && check !== 'healthy') return `is ${check} by its image’s own health check`;
  if (!(host.now() - Date.parse(startedAt) >= STABLE_MS)) return 'has not stayed up';
  return undefined;
}

/** Waits for every service to be up, and fails naming those that are not. */
async function waitServices(host: Host, name: string, app: ContainerApp): Promise<void> {
  let waiting = Object.keys(app.services);
  const why = new Map<string, string>();
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const still: string[] = [];
    for (const service of waiting) {
      const reason = await notUp(host, name, service, app.services[service]?.health);
      if (reason === undefined) continue;
      still.push(service);
      why.set(service, reason);
    }
    waiting = still;
    if (waiting.length === 0) return;
    await host.sleep(WAIT_MS);
  }
  throw new Failed(
    `${name} did not come up in two minutes: ${waiting.map((service) => `${service} ${why.get(service)}`).join('; ')}.`,
    `sv logs ${name} shows what its services printed.`,
  );
}

/**
 * One container app (operator-cli §6.4.7): its network, its database and role if a service asks for one, its files, what its services
 * are given that is secret, its containers, and the wait for each to be up. The proxy entry is added by the caller once this has
 * returned, so the proxy answers for its host only once every service is up.
 */
export async function applyContainerApp(
  run: AppRun,
  name: string,
  app: ContainerApp,
): Promise<AppResult> {
  const { host, suite, generated, lock } = run;
  const network = NETWORK.app(name);
  await ensureNetwork(host, network);
  const database = usesDatabase(app);
  if (database) await ensureOnNetwork(host, CONTAINER.database, network, []);
  else await leaveNetwork(host, CONTAINER.database, network);
  // The proxy answers to its names, and to this app's own, so that its services reach core and reach themselves by their public name.
  await ensureOnNetwork(host, CONTAINER.proxy, network, [
    ...run.names,
    containerHost(suite, name, app),
  ]);

  let credentials: Record<string, string> | undefined;
  const databaseName = appDatabaseOf(name);
  if (database) {
    const password = await generated.ensure(`role-app-${name}-password`, () =>
      generated.random(24),
    );
    // Never through the pooler, which only an app that declares it can use.
    await ensureDatabase(
      host,
      databaseName,
      databaseName,
      password.value,
      appRoleLimit(suite, name, false),
    );
    credentials = {
      // The server is on a private network and speaks no TLS.
      url: `postgres://${databaseName}:${password.value}@${CONTAINER.database}:5432/${databaseName}?sslmode=disable`,
      host: CONTAINER.database,
      port: '5432',
      name: databaseName,
      user: databaseName,
      password: password.value,
    };
  }

  const given: Record<string, Record<string, string>> = {};
  for (const [service, definition] of Object.entries(app.services)) {
    const environment: Record<string, string> = {};
    for (const variable of definition.secrets ?? []) {
      const value = run.operatorSecrets[name]?.[variable];
      // Refused before anything was changed, by the checks of step 1.
      if (value === undefined) throw new Error(`${name} has no value for ${variable}`);
      environment[variable] = value;
    }
    for (const [part, variable] of Object.entries(definition.database ?? {}))
      environment[variable] = (credentials as Record<string, string>)[part] as string;
    if (Object.keys(environment).length > 0) given[service] = environment;
  }
  const secretsName = containerSecretsFile(name);
  const hasSecrets = Object.keys(given).length > 0;
  if (hasSecrets) await generated.write(secretsName, containerSecretsCompose(given));
  else await rm(generated.pathOf(secretsName), { force: true });

  // A container app is no client at core: one it had as another kind of app goes.
  if (run.hadClient(name)) await removeClient(host, name);

  const fileDigests = await copyContainerFiles(run.from, run.stateDir, name, app);
  const images = Object.fromEntries(
    Object.keys(app.services).map((service) => [
      service,
      run.imageOverrides?.containers?.[name]?.[service] ??
        byDigest(lock.containers?.[name]?.[service] as Digest),
    ]),
  );
  const composeFile = path.join(run.release, 'apps', name, 'compose.yml');
  await mkdir(path.dirname(composeFile), { recursive: true });
  await writeFile(
    composeFile,
    containerCompose({
      name,
      app,
      images,
      stateDir: run.stateDir,
      publishPorts: run.publishPorts,
      fileDigests,
    }),
  );
  await composeUp(host, {
    project: PROJECT.app(name),
    // The secrets after the app's own file, and the operator's overrides last of all (contracts/suite.md §5).
    files: [
      composeFile,
      ...(hasSecrets ? [generated.pathOf(secretsName)] : []),
      ...run.overrideFiles(name),
    ],
    waitSeconds: 60,
    wait: false,
  });
  await waitServices(host, name, app);
  return {
    kind: 'container',
    ...(database ? { database: databaseName, role: databaseName } : {}),
    healthy: true,
    site: containerSite(suite, name, app),
  };
}

/** Removes the containers, the network and the copied files of an app, whichever kind it was. Its volumes and data stay. */
export async function removeContainers(host: Host, stateDir: string, name: string): Promise<void> {
  const containers = await projectContainers(host, PROJECT.app(name));
  if (containers.length > 0) await host.docker(['rm', '--force', ...containers]);
  for (const container of [CONTAINER.proxy, CONTAINER.database]) {
    await host.docker(['network', 'disconnect', NETWORK.app(name), container]);
  }
  await host.docker(['network', 'rm', NETWORK.app(name)]);
  await rm(containerFilesDir(stateDir, name), { recursive: true, force: true });
}
