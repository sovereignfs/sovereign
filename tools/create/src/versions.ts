import pkg from '../package.json' with { type: 'json' };

/**
 * The versions an app made by `npm create @sovereignfs app` depends on. The two Sovereign packages are ranges that include the release
 * this one was made with; a test holds them to the packages in this repository, so they cannot drift from what the template was
 * written against.
 */
export const APP_DEPENDENCIES = {
  // `@sovereignfs/ui`'s index reaches these two, which it lists as optional peers: an app has to have them for its build to resolve.
  '@dnd-kit/core': '^6.3.1',
  '@dnd-kit/sortable': '^10.0.0',
  // The sign-in: the package's preset, pages' flows and core as a way in, on better-auth at the one version the package names.
  // The database driver for a SQLite file and sqld (`@sovereignfs/auth/database`); pg is PostgreSQL's.
  '@libsql/client': '^0.18.0',
  '@sovereignfs/auth': '^0.10.0',
  '@sovereignfs/config': '^0.1.0',
  // 0.2 has the worker's push handlers and `usePush`, which the template's notifications use; 0.4 adds the device vault, which the
  // template does not turn on (RFC 0012). 0.5 asks a browser's push service nothing before notifications are allowed.
  '@sovereignfs/pwa': '^0.5.0',
  // Web Push for the app's server: the key, the store's shape, the outbox and the subscription route. 0.3 adds a store for Drizzle,
  // which the template, with none, does not use.
  '@sovereignfs/push': '^0.3.0',
  // 2.11 answers core's export request (`handleExportRequest`), which the template mounts; 2.10 has the typed `User` the package's
  // `userOf` gives, on 2.9's sign-in for a session the app keeps (`finishSignIn`). 2.11.1 checks the ID token's signature.
  // 2.14 has direct sign-in, which `@sovereignfs/auth` 0.10 and the app's own pages use.
  '@sovereignfs/sdk': '^2.14.0',
  '@sovereignfs/storage': '^0.1.0',
  // 0.104 has `PushControl`; 0.105 writes `SessionsPanel`'s times the same on the server and in the browser; 0.106 has
  // `LinkSovereignPanel`, on the security page; 0.107 has the app frame (`AppFrame`, `AppSidebar`, `SettingsDialog`); 0.108
  // has `SourceEditor`, 0.109 `CompareView` and `MergeView`, 0.110 the Markdown round-trip check, 0.111 the device vault's screens,
  // which `@sovereignfs/pwa` 0.4 needs, 0.112 the layout components (`Stack`, `Row`,
  // `Section`), and 0.113 is published file by file.
  '@sovereignfs/ui': '^0.114.0',
  'better-auth': '1.7.30',
  next: '^16.5.2',
  pg: '^8.23.1',
  react: '^19.3.1',
  'react-dom': '^19.3.1',
} as const;

/**
 * What an app made with `--encryption` needs on top: the SDK release whose `/keys` encrypts a document (sdk §9.4). Held to this
 * repository's SDK by the same test.
 */
export const ENCRYPTION_DEPENDENCIES = {
  '@sovereignfs/sdk': '^2.14.0',
} as const;

export const APP_DEV_DEPENDENCIES = {
  // Makes the image's label and port from the manifest, and checks the manifest (`sovereign-manifest`).
  '@sovereignfs/manifest': '^0.5.0',
  '@types/node': '^24.19.2',
  '@types/pg': '^8.23.1',
  '@types/react': '^19.3.0',
  '@types/react-dom': '^19.3.0',
  typescript: '~6.0.3',
} as const;

/** This package's own version, which an app pins exactly so `sync` and the shared workflows run the same checks for everyone. */
export const CREATE_VERSION: string = pkg.version;

/**
 * The commit of sovereignfs/sovereign whose shared workflows (`app-promotion.yml`, `app-release.yml`) an app calls. Moved here, by a
 * commit of its own, when they change; an app takes it with its next `npm create @sovereignfs sync`.
 */
export const SHARED_WORKFLOWS_REF = 'ca67af3c6bfe15b9a8d29c51fe0120f3312dea61';

/**
 * The managers an app made with pnpm or Yarn pins in its `packageManager` field, which corepack reads in the image and in CI. pnpm is the one
 * this repository uses (a test holds them together); Yarn is the latest 4.
 */
export const PNPM_VERSION = '11.28.9';
export const YARN_VERSION = '4.18.1';
