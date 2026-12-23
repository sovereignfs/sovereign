import { normalise, variablePrefix } from '@sovereignfs/manifest';
import { stringify } from 'yaml';
import {
  DEFAULT_MAX_CONNECTIONS,
  appPool,
  corePool,
  maxConnectionsOf,
} from '../suite/connections.js';
import {
  MAIL_HOST,
  MAIL_SMTP_PORT,
  MAIL_UI_PORT,
  environmentOf,
  usesMailpit,
} from '../suite/environment.js';
import {
  hasDatabase,
  isHosted,
  type ContainerApp,
  type Digest,
  type Lock,
  type Manifest,
  type Suite,
} from '../suite/types.js';
import { signsInDirectly } from '../suite/apps.js';
import { containerHost, parsePublish, targetOf } from '../suite/container.js';
import {
  CA_DIR_IN_CONTAINER,
  CA_IN_CONTAINER,
  CONTAINER,
  DATA_VOLUME,
  NETWORK,
  PROJECT,
  SECRETS_IN_CONTAINER,
  filesFolder,
  filesTarget,
} from './names.js';

/** An image, by the digest the lock pins, so a moved tag cannot change what runs (operator-cli §5). */
export function byDigest(image: Digest): string {
  return `${image.ref}@${image.digest}`;
}

/** The images to run, by the digest the lock pins unless a test says otherwise. */
export type ImageOverrides = Partial<
  Record<'core' | 'proxy' | 'database' | 'cli' | 'mail' | 'pooler', string>
> & {
  /** Images for hosted apps, by name. */
  apps?: Record<string, string>;
  /** Images for container apps, by app and then by service. */
  containers?: Record<string, Record<string, string>>;
};

export type BaseInput = {
  /** Used by tests that run a locally built image, which has no registry digest. Nothing in the toolkit sets it. */
  imageOverrides?: ImageOverrides;
  suite: Suite;
  lock: Lock;
  /** The server’s state directory, where secrets and the proxy’s own files live at paths that do not change between deployments. */
  stateDir: string;
  publishPorts: boolean;
  /** Names of the secret files core is given, from the server and from the operator, each at `<stateDir>/secrets/<name>`. */
  coreSecrets: string[];
  /** Whether containers must trust the proxy’s own authority (`tls.mode: internal`). */
  internalCa: boolean;
  /** Every network the proxy and the database server are on besides core’s, and the public names the proxy answers to. */
  names: string[];
};

const yaml = (document: unknown) => stringify(document, { lineWidth: 0 });

/** The public names of the instance: core’s own, and one for each hosted app (operator-cli §6.4). */
export function publicNames(suite: Suite): { core: string; apps: Record<string, string> } {
  const apps: Record<string, string> = {};
  for (const [name, app] of Object.entries(suite.apps ?? {})) {
    if (isHosted(app)) apps[name] = `${name}.${suite.domain}`;
  }
  return { core: suite.domain, apps };
}

/** Where core sends mail on a development or staging instance, until the operator says otherwise (contracts/suite.md §1.1). */
function mailDefaults(suite: Suite): Record<string, string> {
  return usesMailpit(suite)
    ? {
        SV_SMTP_HOST: MAIL_HOST,
        SV_SMTP_PORT: String(MAIL_SMTP_PORT),
        SV_SMTP_FROM: `noreply@${suite.domain}`,
      }
    : {};
}

/**
 * Core’s environment: what the deployment provides, then the operator’s own settings, which may not set what the deployment provides.
 * The mail settings Mailpit needs come first, so any the operator sets win.
 */
export function coreEnvironment(input: BaseInput): Record<string, string> {
  const { suite, coreSecrets, internalCa } = input;
  const env: Record<string, string> = {
    ...mailDefaults(suite),
    ...(suite.core.env ?? {}),
    SV_URL: `https://${suite.domain}`,
    // What the instance is for, from suite.yml and from nowhere else: core refuses its seed on anything but development and staging.
    SV_ENVIRONMENT: environmentOf(suite),
    // How many connections core's pool may hold, which its role's limit is set from (operator-cli §6.4.4).
    SV_POSTGRES_POOL_MAX: String(corePool(suite)),
    SV_DB_DIALECT: 'postgres',
    SV_POSTGRES_URL_FILE: `${SECRETS_IN_CONTAINER}/SV_POSTGRES_URL`,
    SV_AUTH_SECRET_FILE: `${SECRETS_IN_CONTAINER}/SV_AUTH_SECRET`,
    SV_FIELD_ENCRYPTION_KEYS_FILE: `${SECRETS_IN_CONTAINER}/SV_FIELD_ENCRYPTION_KEYS`,
    // People's own files, in core's folder of the shared volume (core-app §4.6, RFC 0004 §1).
    SV_STORAGE_DRIVER: 'fs',
    SV_STORAGE_PATH: filesTarget('core'),
    SV_STORAGE_SIGNING_KEY_FILE: `${SECRETS_IN_CONTAINER}/SV_STORAGE_SIGNING_KEY`,
  };
  for (const name of coreSecrets) {
    if (!(name in GENERATED_FOR_CORE)) env[`${name}_FILE`] = `${SECRETS_IN_CONTAINER}/${name}`;
  }
  if (internalCa) env.NODE_EXTRA_CA_CERTS = CA_IN_CONTAINER;
  return env;
}

/** The secrets the server makes for core, which an operator’s secrets must not repeat. */
export const GENERATED_FOR_CORE: Record<string, true> = {
  SV_POSTGRES_URL: true,
  SV_AUTH_SECRET: true,
  SV_FIELD_ENCRYPTION_KEYS: true,
  SV_STORAGE_SIGNING_KEY: true,
};

/** The shared volume of people's files, which `sv apply` makes and every project that mounts part of it names as external. */
const DATA_VOLUME_DECLARATION = { [DATA_VOLUME]: { external: true, name: DATA_VOLUME } };

/** One app's folder of the shared volume, at the path the app finds it (RFC 0004 §1), and nothing else of the volume. */
const filesMount = (name: string) => ({
  type: 'volume',
  source: DATA_VOLUME,
  target: filesTarget(name),
  volume: { subpath: filesFolder(name) },
});

/** core’s compose project. The environment is inline and every mount is at a path that does not change, so a deployment that changes nothing recreates nothing. */
export function coreCompose(input: BaseInput): string {
  const { lock, stateDir, coreSecrets, internalCa } = input;
  const volumes = coreSecrets.map((name) => ({
    type: 'bind',
    source: `${stateDir}/secrets/${name}`,
    target: `${SECRETS_IN_CONTAINER}/${name}`,
    read_only: true,
  }));
  if (internalCa) {
    volumes.push({
      type: 'bind',
      source: `${stateDir}/pki`,
      target: CA_DIR_IN_CONTAINER,
      read_only: true,
    });
  }
  return yaml({
    name: PROJECT.core,
    services: {
      core: {
        image: input.imageOverrides?.core ?? byDigest(lock.images.core),
        container_name: CONTAINER.core,
        restart: 'unless-stopped',
        environment: coreEnvironment(input),
        volumes: [...volumes, filesMount('core')],
        networks: [NETWORK.core],
      },
    },
    networks: { [NETWORK.core]: { external: true } },
    volumes: DATA_VOLUME_DECLARATION,
  });
}

/** The database server: one for the instance, on core’s network, with the other networks joined by `sv apply` itself. */
export function databaseCompose(input: BaseInput): string {
  const { lock, stateDir } = input;
  return yaml({
    name: PROJECT.database,
    services: {
      database: {
        image: input.imageOverrides?.database ?? byDigest(lock.images.database),
        container_name: CONTAINER.database,
        restart: 'unless-stopped',
        // Only when it is not PostgreSQL's own default, so a file that says nothing does not restart the server on the deployment that brings this.
        ...(maxConnectionsOf(input.suite) === DEFAULT_MAX_CONNECTIONS
          ? {}
          : { command: ['postgres', '-c', `max_connections=${maxConnectionsOf(input.suite)}`] }),
        environment: {
          POSTGRES_USER: 'sovereign',
          POSTGRES_DB: 'postgres',
          POSTGRES_PASSWORD_FILE: `${SECRETS_IN_CONTAINER}/postgres-admin-password`,
        },
        volumes: [
          'postgres-data:/var/lib/postgresql',
          {
            type: 'bind',
            source: `${stateDir}/secrets/postgres-admin-password`,
            target: `${SECRETS_IN_CONTAINER}/postgres-admin-password`,
            read_only: true,
          },
        ],
        healthcheck: {
          test: ['CMD-SHELL', 'pg_isready -U sovereign -d postgres'],
          interval: '5s',
          timeout: '5s',
          retries: 12,
          start_period: '10s',
        },
        networks: [NETWORK.core],
      },
    },
    networks: { [NETWORK.core]: { external: true } },
    volumes: { 'postgres-data': {} },
  });
}

/**
 * Mailpit, on a development or staging instance (operator-cli §6.4.2): it takes the mail core sends and keeps it for someone to read. Its
 * SMTP port is on core’s network and nowhere else. Its inbox is published on the server’s loopback address only, so that the one way to read
 * it is through SSH (`sv mail`): it holds the links that verify and reset accounts.
 */
export function mailCompose(input: BaseInput): string {
  const { lock, publishPorts } = input;
  const image = input.imageOverrides?.mail ?? (lock.images.mail && byDigest(lock.images.mail));
  if (!image) throw new Error('suite.lock has no image for Mailpit');
  return yaml({
    name: PROJECT.mail,
    services: {
      mail: {
        image,
        container_name: CONTAINER.mail,
        restart: 'unless-stopped',
        environment: {
          // Core sends without a login and without TLS, on a network of its own: nothing here is worth protecting in transit.
          MP_SMTP_AUTH_ACCEPT_ANY: 'true',
          MP_SMTP_AUTH_ALLOW_INSECURE: 'true',
          MP_DATABASE: '/data/mailpit.db',
        },
        ...(publishPorts ? { ports: [`127.0.0.1:${MAIL_UI_PORT}:8025`] } : {}),
        volumes: ['mailpit-data:/data'],
        healthcheck: {
          test: ['CMD', '/mailpit', 'readyz'],
          interval: '5s',
          timeout: '5s',
          retries: 12,
          start_period: '5s',
        },
        networks: [NETWORK.core],
      },
    },
    networks: { [NETWORK.core]: { external: true } },
    volumes: { 'mailpit-data': {} },
  });
}

/**
 * The pooler (operator-cli §6.4.5): PgBouncer from this repository's own image. It publishes no port. It is on core's network, to reach the
 * database server; the networks of the apps that go through it are added by `sv apply`, which knows which they are. Its three files are
 * mounted one by one from the state directory, where they are written in place so that a reload sees them.
 */
export function poolerCompose(input: BaseInput): string {
  const { lock, stateDir } = input;
  const image =
    input.imageOverrides?.pooler ?? (lock.images.pooler && byDigest(lock.images.pooler));
  if (!image) throw new Error('suite.lock has no image for the pooler');
  return yaml({
    name: PROJECT.pooler,
    services: {
      pooler: {
        image,
        container_name: CONTAINER.pooler,
        restart: 'unless-stopped',
        volumes: ['pgbouncer.ini', 'pg_hba.conf', 'userlist.txt'].map((file) => ({
          type: 'bind',
          source: `${stateDir}/pooler/${file}`,
          target: `/etc/pgbouncer/${file}`,
          read_only: true,
        })),
        cap_drop: ['ALL'],
        security_opt: ['no-new-privileges:true'],
        healthcheck: {
          test: ['CMD', 'pg_isready', '-h', '/var/run/pgbouncer', '-p', '6432'],
          interval: '5s',
          timeout: '5s',
          retries: 12,
          start_period: '2s',
        },
        networks: [NETWORK.core],
      },
    },
    networks: { [NETWORK.core]: { external: true } },
  });
}

/** The proxy: the only container that publishes a port, and the one every public name leads to. */
export function proxyCompose(input: BaseInput): string {
  const { lock, stateDir, publishPorts } = input;
  return yaml({
    name: PROJECT.proxy,
    services: {
      proxy: {
        image: input.imageOverrides?.proxy ?? byDigest(lock.images.proxy),
        container_name: CONTAINER.proxy,
        restart: 'unless-stopped',
        ...(publishPorts ? { ports: ['80:80', '443:443'] } : {}),
        volumes: [
          'caddy-data:/data',
          'caddy-config:/config',
          // The folder, not the Caddyfile: a file mounted alone goes stale in the container when it is replaced, and it is replaced
          // each time it changes.
          {
            type: 'bind',
            source: `${stateDir}/proxy`,
            target: '/etc/caddy',
            read_only: true,
          },
        ],
        healthcheck: {
          test: ['CMD', 'wget', '-q', '--spider', 'http://127.0.0.1:2019/config/'],
          interval: '5s',
          timeout: '5s',
          retries: 12,
          start_period: '5s',
        },
        networks: [NETWORK.core],
      },
    },
    networks: { [NETWORK.core]: { external: true } },
    volumes: { 'caddy-data': {}, 'caddy-config': {} },
  });
}

/** One public name the proxy answers for: all of it to one container, or as a container app's routes say. */
export type Site =
  | { host: string; container: string; port: number }
  | {
      host: string;
      routes: {
        path?: string[];
        header?: Record<string, string>;
        /** A `container:port`. */
        upstream: string;
        h2c: boolean;
      }[];
    };

/** A container app's site (operator-cli §6.4.7). Services are named to the proxy by their containers, since it is on several networks. */
export function containerSite(suite: Suite, name: string, app: ContainerApp): Site {
  const host = containerHost(suite, name, app);
  if (!app.routes) {
    const [service, definition] = Object.entries(app.services)[0] as [string, { port?: number }];
    return { host, container: CONTAINER.service(name, service), port: definition.port as number };
  }
  return {
    host,
    routes: app.routes.map((route) => {
      const { service, port } = targetOf(route.to);
      return {
        ...(route.path ? { path: route.path } : {}),
        ...(route.header ? { header: route.header } : {}),
        upstream: `${CONTAINER.service(name, service)}:${port}`,
        h2c: route.protocol === 'h2c',
      };
    }),
  };
}

/**
 * A site's block. With routes, they are inside `route`, which keeps them in the order written: the first that matches takes the request,
 * and what none matches is answered 404. Every value comes from `suite.yml`, whose schema lets none hold what Caddy's file reads as more
 * than a value.
 */
function siteBlock(site: Site): string {
  if ('container' in site)
    return `${site.host} {\n\treverse_proxy ${site.container}:${site.port}\n}\n`;
  const matchers: string[] = [];
  const handlers: string[] = [];
  site.routes.forEach((route, index) => {
    const upstream = `${route.h2c ? 'h2c://' : ''}${route.upstream}`;
    if (!route.path && !route.header) {
      handlers.push(`\t\treverse_proxy ${upstream}`);
      return;
    }
    matchers.push(
      [
        `\t@route${index} {`,
        ...(route.path ? [`\t\tpath ${route.path.join(' ')}`] : []),
        ...Object.entries(route.header ?? {}).map(
          ([field, value]) => `\t\theader ${field} ${value}`,
        ),
        '\t}',
      ].join('\n'),
    );
    handlers.push(`\t\treverse_proxy @route${index} ${upstream}`);
  });
  if (site.routes.every((route) => route.path || route.header)) handlers.push('\t\trespond 404');
  return `${[`${site.host} {`, ...matchers, '\troute {', ...handlers, '\t}', '}'].join('\n')}\n`;
}

/**
 * The proxy’s configuration: one site for core, one for each hosted app and one for each container app, each sent to its containers by
 * name on its network. TLS ends here (operator-cli §6.4). With `internal`, certificates are made by the proxy’s own authority, for a
 * machine with no public port.
 */
export function caddyfile(suite: Suite, upstreams: Site[]): string {
  const global: string[] = [];
  if (suite.tls?.mode === 'internal') {
    global.push('\tlocal_certs', '\tskip_install_trust');
  } else if (suite.tls?.email) {
    global.push(`\temail ${suite.tls.email}`);
  }
  const sites = upstreams.map(siteBlock).join('\n');
  return [
    '# Written by sv apply. Do not edit it: the next deployment writes it again.',
    ...(global.length > 0 ? ['{', ...global, '}', ''] : ['']),
    sites,
    'import /etc/caddy/overrides/*.caddy',
    '',
  ].join('\n');
}

/** What a hosted app is given to run with (contracts/app-manifest.md §3), and what it needs mounted. */
export type AppInput = {
  name: string;
  suite: Suite;
  /** The image, by the digest the lock pins unless a test says otherwise. */
  image: string;
  manifest: Manifest;
  /** Its client at core. Only an app that signs people in through core has one (contracts/app-manifest.md §2.3). */
  clientId?: string;
  stateDir: string;
  /** Names of the secret files in `secrets/`, by the variable each is given as, for this app. */
  secrets: Record<string, string>;
  internalCa: boolean;
  /** Whether it goes through the pooler: its container is then labelled, so a change of route recreates it (operator-cli §6.4.5). */
  pooled?: boolean;
};

/** The label an app routed through the pooler carries. An app that is not routed carries none, so one that never meets it is not changed. */
export const DATABASE_ROUTE_LABEL = 'io.github.sovereignfs.database-route';

/** The public address of an app: a subdomain of the instance's domain. */
export const appOrigin = (suite: Suite, name: string) => `https://${name}.${suite.domain}`;

/**
 * An app's environment (contracts/app-manifest.md §3): its port, its address, and with `signIn` core's address and its client ID, and its
 * secrets by their `_FILE` form, then the operator's own settings, which may not set what the deployment provides.
 */
export function appEnvironment(input: AppInput): Record<string, string> {
  const { suite, name, manifest, clientId, secrets, internalCa } = input;
  const prefix = variablePrefix(manifest);
  const env: Record<string, string> = {};
  const app = suite.apps?.[name];
  if (app && isHosted(app)) Object.assign(env, app.env ?? {});
  Object.assign(env, {
    // The port the manifest says, so the app listens where the proxy and the health check look (contracts/app-manifest.md §3, §4).
    PORT: String(manifest.port),
    [`${prefix}_URL`]: appOrigin(suite, name),
  });
  // Core's address and the app's client are given to an app that signs people in through core, and to no other.
  if (clientId !== undefined) {
    env[`${prefix}_CORE_URL`] = `https://${suite.domain}`;
    env[`${prefix}_CORE_CLIENT_ID`] = clientId;
    if (app && isHosted(app) && signsInDirectly(suite, app, manifest))
      env[`${prefix}_CORE_DIRECT`] = 'true';
  }
  if (keepsFiles(manifest)) {
    // The instance's defaults, under what the operator set (RFC 0004 §5); the driver and the folder are the instance's.
    env[`${prefix}_STORAGE_QUOTA_MB`] ??= String(DEFAULT_QUOTA_MB);
    env[`${prefix}_STORAGE_FILE_QUOTA`] ??= String(DEFAULT_FILE_QUOTA);
    env[`${prefix}_STORAGE_DRIVER`] = 'fs';
    env[`${prefix}_STORAGE_PATH`] = filesTarget(name);
  }
  if (hasDatabase(manifest)) {
    env[`${prefix}_DB_DIALECT`] = 'postgres';
    env[`${prefix}_POSTGRES_POOL_MAX`] = String(appPool(suite, name));
  }
  for (const variable of Object.keys(secrets))
    env[`${variable}_FILE`] = `${SECRETS_IN_CONTAINER}/${variable}`;
  if (internalCa) env.NODE_EXTRA_CA_CERTS = CA_IN_CONTAINER;
  return env;
}

/** Whether an app keeps people's files the suite's way: a manifest 3 with `storage` (RFC 0004 §5). */
export const keepsFiles = (manifest: Manifest) => normalise(manifest).storage;

/** The quota an instance gives an app's people when the operator sets none (RFC 0004, Settled in review). */
export const DEFAULT_QUOTA_MB = 204800;
export const DEFAULT_FILE_QUOTA = 1000;

/** A hosted app's compose project: its own, so it can be started, upgraded and removed alone (operator-cli §6.4). */
export function appCompose(input: AppInput): string {
  const { name, stateDir, manifest, secrets, internalCa } = input;
  const volumes: unknown[] = Object.entries(secrets).map(([variable, file]) => ({
    type: 'bind',
    source: `${stateDir}/secrets/${file}`,
    target: `${SECRETS_IN_CONTAINER}/${variable}`,
    read_only: true,
  }));
  if (internalCa)
    volumes.push({
      type: 'bind',
      source: `${stateDir}/pki`,
      target: CA_DIR_IN_CONTAINER,
      read_only: true,
    });
  const named: Record<string, object> = {};
  (manifest.data ?? []).forEach((target, index) => {
    named[`data-${index}`] = {};
    volumes.push({ type: 'volume', source: `data-${index}`, target });
  });
  if (keepsFiles(manifest)) volumes.push(filesMount(name));
  return yaml({
    name: PROJECT.app(name),
    services: {
      app: {
        image: input.image,
        container_name: CONTAINER.app(name),
        restart: 'unless-stopped',
        environment: appEnvironment(input),
        ...(input.pooled ? { labels: { [DATABASE_ROUTE_LABEL]: 'pooler' } } : {}),
        volumes,
        networks: [NETWORK.app(name)],
        stop_grace_period: '30s',
      },
    },
    networks: { [NETWORK.app(name)]: { external: true } },
    ...(Object.keys(named).length > 0 || keepsFiles(manifest)
      ? { volumes: { ...named, ...(keepsFiles(manifest) ? DATA_VOLUME_DECLARATION : {}) } }
      : {}),
  });
}

/** The label a service carries that mounts files, so that a changed file makes a new container, which a bind mount alone would not. */
export const FILES_LABEL = 'io.github.sovereignfs.files';

/** A value as Compose must be given it: it reads `$` as the start of a variable of its own, and `$$` as a dollar sign. */
const literal = (value: string) => value.replace(/\$/g, () => '$$');

const literals = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, literal(value)]));

export type ContainerInput = {
  name: string;
  app: ContainerApp;
  /** Each service's image, by the digest the lock pins unless a test says otherwise. */
  images: Record<string, string>;
  stateDir: string;
  /** Whether the ports the services list are published: always, except in a test that shares a machine. */
  publishPorts: boolean;
  /** A digest of the files each service mounts, by service; none for a service that mounts none. */
  fileDigests: Record<string, string>;
};

/**
 * A container app's Compose project (operator-cli §6.4.7): its services on one network of their own, where each reaches the others by
 * its name. Its secrets and its database's variables are not here, so no release holds one: `containerSecretsCompose` gives them.
 */
export function containerCompose(input: ContainerInput): string {
  const { name, app, images, stateDir, publishPorts, fileDigests } = input;
  const named: Record<string, object> = {};
  const services = Object.fromEntries(
    Object.entries(app.services).map(([service, definition]) => {
      const volumes = [
        ...(definition.volumes ?? []).map((target, index) => {
          const volume = `${service}-data-${index}`;
          named[volume] = {};
          return { type: 'volume', source: volume, target: literal(target) };
        }),
        ...Object.entries(definition.files ?? {}).map(([target, source]) => ({
          type: 'bind',
          source: `${stateDir}/files/${name}/${source}`,
          target: literal(target),
          read_only: true,
        })),
      ];
      const environment = literals(definition.env ?? {});
      const digest = fileDigests[service];
      const ports = publishPorts
        ? (definition.publish ?? []).map((written) => {
            const { server, container, protocol } = parsePublish(written);
            return `${server}:${container}/${protocol}`;
          })
        : [];
      return [
        service,
        {
          image: images[service],
          container_name: CONTAINER.service(name, service),
          restart: 'unless-stopped',
          ...(Object.keys(environment).length > 0 ? { environment } : {}),
          ...(digest === undefined ? {} : { labels: { [FILES_LABEL]: digest } }),
          ...(ports.length > 0 ? { ports } : {}),
          ...(volumes.length > 0 ? { volumes } : {}),
          networks: [NETWORK.app(name)],
          stop_grace_period: '30s',
        },
      ];
    }),
  );
  return yaml({
    name: PROJECT.app(name),
    services,
    networks: { [NETWORK.app(name)]: { external: true } },
    ...(Object.keys(named).length > 0 ? { volumes: named } : {}),
  });
}

/**
 * What each service is given that is secret, as a Compose file of its own, which is kept in `secrets/` and given after the app's. Every
 * value is written quoted on one line, and the file with no newline at its end, so that writing it again changes nothing.
 */
export function containerSecretsCompose(values: Record<string, Record<string, string>>): string {
  return stringify(
    {
      services: Object.fromEntries(
        Object.entries(values).map(([service, environment]) => [
          service,
          { environment: literals(environment) },
        ]),
      ),
    },
    {
      lineWidth: 0,
      defaultStringType: 'QUOTE_DOUBLE',
      defaultKeyType: 'PLAIN',
      doubleQuotedAsJSON: true,
    },
  ).trimEnd();
}
