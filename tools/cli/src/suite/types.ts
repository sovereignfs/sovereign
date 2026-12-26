import type { Manifest } from '@sovereignfs/manifest';

/** `suite.yml`, as the schema allows it (contracts/suite.md §1). Read from a file that has passed the schema. */
export type Launcher = {
  description?: string;
  icon?: string;
  launchUrl?: string;
  show?: boolean;
};

export type HostedApp = {
  image: string;
  manifest?: string;
  /** Its connection pool size, instead of `database.connections.app` (contracts/suite.md §1.3). */
  connections?: number;
  env?: Record<string, string>;
  /** The operator's yes to the app showing its own sign-in page, which its manifest asks for (`signIn.direct`, core-app §3.6.7). */
  directSignIn?: boolean;
  launcher?: Launcher;
};

export type ExternalApp = {
  external: true;
  name: string;
  redirect: string[];
  postLogout?: string[];
  backChannel?: string;
  /** Where core tells the app that a person who used it deleted their account (core-app §4.5). */
  accountDeleted?: string;
  /** Where core asks the app for a person's part of their export (core-app §4.7.2). */
  export?: string;
  /** Where core's key release sends a person back with the app's key: set, the app may use encryption (core-app §5.6). */
  keyReturn?: string;
  /** Its page that core's emailed links lead to, for one with its own sign-in page (core-app §3.6.7). */
  directReturn?: string;
  scopes?: string[];
  type?: 'confidential' | 'public';
  trusted?: boolean;
  /** It may show its own sign-in page for core's accounts (core-app §3.6.7): only a trusted, confidential app. */
  directSignIn?: boolean;
  launcher?: Launcher;
};

/** The variables a service is given its database in, by the names the operator chose (contracts/suite.md §1.7). */
export type DatabaseVariables = Partial<
  Record<'url' | 'host' | 'port' | 'name' | 'user' | 'password', string>
>;

/** One container of a container app. */
export type Service = {
  image: string;
  /** The HTTP port the whole host goes to, in an app with no `routes`. */
  port?: number;
  env?: Record<string, string>;
  /** Names of variables whose values are in `secrets.age.yml`, under the app. */
  secrets?: string[];
  database?: DatabaseVariables;
  /** A path in the container, and the file under `files/<app>/` mounted there. */
  files?: Record<string, string>;
  /** Paths in the container kept between deployments. */
  volumes?: string[];
  /** Ports of the server sent to the service, `7400/udp` or `8443:443/tcp`. */
  publish?: string[];
  health?: { port: number; path: string };
};

export type Route = {
  path?: string[];
  header?: Record<string, string>;
  /** A `service:port`. */
  to: string;
  protocol?: 'http' | 'h2c';
};

/** Images run as they are, with no manifest and no sign-in (operator-cli §6.4.7). */
export type ContainerApp = {
  container: true;
  host?: string;
  /** Its connection pool size, instead of `database.connections.app`, when a service asks for a database. */
  connections?: number;
  services: Record<string, Service>;
  routes?: Route[];
};

export type App = HostedApp | ExternalApp | ContainerApp;

export const isExternal = (app: App): app is ExternalApp => 'external' in app;

export const isContainer = (app: App): app is ContainerApp => 'container' in app;

/** An app built for the suite: an image with a manifest. Ask this, not "not external", wherever a manifest is read. */
export const isHosted = (app: App): app is HostedApp => !isExternal(app) && !isContainer(app);

export type Environment = 'development' | 'staging' | 'production';

export type Suite = {
  schema: 1;
  domain: string;
  environment?: Environment;
  core: { version: string; env?: Record<string, string> };
  database: {
    version: string;
    maxConnections?: number;
    connections?: { core?: number; app?: number };
    pooler?: { poolSize?: number; maxClients?: number };
  };
  server: {
    host: string;
    port?: number;
    user?: string;
    deploy?: 'ssh' | 'github';
    hostKey?: string;
  };
  tls?: { mode?: 'per-host' | 'internal'; email?: string };
  secrets: { recipients: string[] };
  apps?: Record<string, App>;
  purge?: string[];
};

export type Digest = { ref: string; digest: string };

/** `suite.lock` (contracts/suite.md §2). */
export type Lock = {
  schema: 1;
  images: {
    cli: Digest;
    core: Digest;
    database: Digest;
    proxy: Digest;
    mail?: Digest;
    pooler?: Digest;
  };
  apps?: Record<string, Digest>;
  /** Each container app's images, by app and then by service. Absent when there is no container app. */
  containers?: Record<string, Record<string, Digest>>;
};

/** An app's manifest (contracts/app-manifest.md §2), as `@sovereignfs/manifest` validates it. */
export type { Manifest };

/** Whether the app has a database: `true`, or the object that says more about it (contracts/app-manifest.md §2.2). */
export const hasDatabase = (manifest: Pick<Manifest, 'database'>): boolean =>
  manifest.database === true ||
  (typeof manifest.database === 'object' && manifest.database !== null);

/** Whether the app declares that it works through a transaction pooler. Only the manifest says so, never a guess. */
export const canPool = (manifest: Pick<Manifest, 'database'>): boolean =>
  typeof manifest.database === 'object' &&
  manifest.database !== null &&
  manifest.database.pooling === 'transaction';
