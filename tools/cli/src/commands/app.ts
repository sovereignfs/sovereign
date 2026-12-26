import { parseArgs, positionals, type Parsed } from '../args.js';
import type { Context } from '../context.js';
import { Refused } from '../errors.js';
import { askOrRefuse, confirm } from '../io.js';
import { appShow } from './remote.js';
import { refuseOverBudget } from './budget.js';
import { readManifest } from '../manifest.js';
import { SuiteFile, readLock, writeLock } from '../suite/files.js';
import { refreshedLock } from '../suite/lock.js';
import { RESERVED_APP_NAMES } from '../suite/names.js';
import { appEnvProblems, asksDirect } from '../suite/apps.js';
import { containerHost } from '../suite/container.js';
import {
  canPool,
  hasDatabase,
  isContainer,
  isExternal,
  isHosted,
  type App,
  type ContainerApp,
  type ExternalApp,
  type HostedApp,
  type Service,
  type Suite,
} from '../suite/types.js';
import type { Document } from 'yaml';

const NAME = /^[a-z][a-z0-9-]{0,30}[a-z0-9]$/;

function checkName(name: string, suite: Suite): void {
  if (!NAME.test(name)) {
    throw new Refused(
      `${name} is not a name an app can have.`,
      'Use 2 to 32 lower-case letters, digits and hyphens, starting with a letter and not ending with a hyphen.',
    );
  }
  if ((RESERVED_APP_NAMES as readonly string[]).includes(name)) {
    throw new Refused(
      `${name} is reserved.`,
      `Core, the proxy and the database use ${RESERVED_APP_NAMES.join(', ')}.`,
    );
  }
  if (suite.purge?.includes(name)) {
    throw new Refused(
      `${name} is waiting to have its data purged.`,
      'Deploy first, so the purge happens, then add it again.',
    );
  }
}

const KIND = {
  'add-hosted': {
    image: 'value',
    manifest: 'value',
    env: 'list',
    'direct-sign-in': 'switch',
    yes: 'switch',
  },
  'add-container': {
    container: 'switch',
    image: 'value',
    port: 'value',
    host: 'value',
    health: 'value',
    volume: 'list',
    publish: 'list',
    env: 'list',
    yes: 'switch',
  },
  'add-external': {
    external: 'switch',
    name: 'value',
    redirect: 'list',
    'post-logout': 'list',
    'back-channel': 'value',
    'account-deleted': 'value',
    export: 'value',
    'key-return': 'value',
    'direct-return': 'value',
    scope: 'list',
    public: 'switch',
    trusted: 'switch',
    'direct-sign-in': 'switch',
    yes: 'switch',
  },
} as const;

function envOf(items: string[] | undefined): Record<string, string> {
  const env: Record<string, string> = {};
  for (const item of items ?? []) {
    const equals = item.indexOf('=');
    if (equals < 1) throw new Refused(`${item} is not NAME=value.`);
    env[item.slice(0, equals)] = item.slice(equals + 1);
  }
  return env;
}

/** Writes `suite.yml` and a refreshed `suite.lock` together: the lock is resolved first, so a failed lookup writes nothing. */
export async function commit(
  ctx: Context,
  file: SuiteFile,
  change: (doc: Document) => void,
): Promise<Suite> {
  const next = file.preview(change);
  const lock = await refreshedLock(next, await readLock(ctx.root), (ref) =>
    ctx.registry.digest(ref),
  );
  await file.edit(change);
  await writeLock(ctx.root, lock);
  return next;
}

const setApp = (file: SuiteFile, name: string, app: App) => (doc: Document) => {
  file.appsMap();
  doc.setIn(['apps', name], doc.createNode(app));
};

async function add(ctx: Context, argv: string[]): Promise<void> {
  const external = argv.includes('--external');
  const container = argv.includes('--container');
  if (external && container) throw new Refused('An app is --external or --container, not both.');
  const args = parseArgs(
    argv,
    KIND[external ? 'add-external' : container ? 'add-container' : 'add-hosted'],
  );
  const usage =
    'sv app add [NAME] --image REF   |   sv app add NAME --external --name N --redirect URL   |   sv app add NAME --container --image REF --port PORT';
  // A hosted app whose manifest is version 2 names itself, so it may be added without a name (contracts/suite.md §1.7).
  if (args.positionals.length > 1 || ((external || container) && args.positionals.length === 0))
    throw new Refused(`Usage: ${usage}`);
  let name = args.positionals[0];
  const file = await SuiteFile.load(ctx.root);
  const suite = file.value;
  const accept = (candidate: string) => {
    checkName(candidate, suite);
    if (suite.apps && candidate in suite.apps) {
      throw new Refused(`${candidate} is already an app.`, 'Use sv app update to change it.');
    }
  };
  if (name !== undefined) accept(name);

  if (container) return addContainer(ctx, file, name as string, args);

  if (external) {
    name = name as string;
    const display = args.values.get('name');
    const redirect = args.lists.get('redirect');
    if (!display || !redirect)
      throw new Refused('An external app needs --name and at least one --redirect.');
    const app: ExternalApp = {
      external: true,
      name: display,
      redirect,
      ...(args.lists.has('post-logout')
        ? { postLogout: args.lists.get('post-logout') as string[] }
        : {}),
      ...(args.values.has('back-channel')
        ? { backChannel: args.values.get('back-channel') as string }
        : {}),
      ...(args.values.has('account-deleted')
        ? { accountDeleted: args.values.get('account-deleted') as string }
        : {}),
      ...(args.values.has('export') ? { export: args.values.get('export') as string } : {}),
      ...(args.values.has('key-return')
        ? { keyReturn: args.values.get('key-return') as string }
        : {}),
      ...(args.values.has('direct-return')
        ? { directReturn: args.values.get('direct-return') as string }
        : {}),
      ...(args.lists.has('scope') ? { scopes: args.lists.get('scope') as string[] } : {}),
      ...(args.switches.has('public') ? { type: 'public' as const } : {}),
      ...(args.switches.has('trusted') ? { trusted: true } : {}),
      ...(args.switches.has('direct-sign-in') ? { directSignIn: true } : {}),
    };
    await commit(ctx, file, setApp(file, name, app));
    ctx.io.err(`Added ${name} as an external app: it gets a sign-in and nothing else.`);
    ctx.io.err(
      'Its client ID and secret are made on the server when you deploy; sv app show NAME --secret then gives you the secret.',
    );
    return;
  }

  const image = args.values.get('image');
  if (!image)
    throw new Refused(
      'A hosted app needs --image REF, or --external for an app that runs elsewhere.',
    );
  const digest = await ctx.registry.digest(image);
  const app: HostedApp = {
    image,
    ...(args.values.has('manifest') ? { manifest: args.values.get('manifest') as string } : {}),
    ...(args.lists.has('env') ? { env: envOf(args.lists.get('env')) } : {}),
  };
  const manifest = await readManifest(
    name ?? image,
    app,
    ctx.registry,
    suite.core.version,
    ctx.fetch,
    digest,
  );
  if (name === undefined) {
    if (manifest.manifest < 2) {
      throw new Refused(
        `${image} has a manifest 1, which does not name the app.`,
        'Give it a name: sv app add NAME --image REF.',
      );
    }
    // The manifest names the app (contracts/suite.md §1.7); if that is not a name an instance accepts, the operator chooses one.
    try {
      accept(manifest.prefix);
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      throw new Refused(
        `${manifest.prefix}, the name the manifest gives, cannot be used: ${error.message}`,
        'Give it a name: sv app add NAME --image REF.',
      );
    }
    name = manifest.prefix;
  }
  const problems = appEnvProblems(name, app, manifest);
  if (problems.length > 0) {
    throw new Refused(
      `That cannot be set:\n${problems.map((p) => `  ${p.at}: ${p.message}`).join('\n')}`,
    );
  }
  ctx.io.err(`${manifest.name} (${name}) at https://${name}.${suite.domain}`);
  if (manifest.signIn) {
    ctx.io.err(`  asks to sign people in with: ${manifest.signIn.scopes.join(', ')}`);
    if ('encryption' in manifest && manifest.encryption) {
      ctx.io.err(
        '  It keeps what people give it encrypted, so this server cannot read it: core will give it each person’s key for it. Not yet reviewed or audited.',
      );
    }
    if (manifest.signIn.scopes.includes('roles')) {
      ctx.io.err(
        '  It will be told whether each person is an admin or the owner, and it is trusted: people are not asked about it.',
      );
    }
  } else {
    ctx.io.err(
      '  It does not sign people in through core: it is not registered there and has no launcher entry.',
    );
  }
  ctx.io.err(
    `  ${
      !hasDatabase(manifest)
        ? 'It needs no database.'
        : canPool(manifest)
          ? 'It gets its own database, and can work through a transaction pooler.'
          : 'It gets its own database, and needs a session, so it connects to the server itself.'
    }`,
  );
  if (asksDirect(manifest)) {
    if (await allowDirect(ctx, name, args)) app.directSignIn = true;
    else ctx.io.err('  People will sign in to it on core’s page.');
  } else if (args.switches.has('direct-sign-in')) {
    throw new Refused(
      `${name} does not ask to show its own sign-in page, so it cannot be allowed one.`,
    );
  }
  await confirm(ctx.io, `Add ${name}?`, args.switches.has('yes'));
  await commit(ctx, file, setApp(file, name, app));
  ctx.io.err(`Added ${name}. Run sv push and sv deploy to start it.`);
}

/**
 * The operator's answer to an app that asks to show its own sign-in page (contracts/app-manifest.md §5.5). `--yes` agrees to adding the
 * app and not to this: without `--direct-sign-in` or a person to ask, it is no.
 */
async function allowDirect(ctx: Context, name: string, args: Parsed): Promise<boolean> {
  ctx.io.err(
    `  It asks to show its own sign-in page. People would type their Sovereign password into ${name}, so whoever controls ${name} could reach everything in their accounts, not only in this app.`,
  );
  if (args.switches.has('direct-sign-in')) return true;
  if (!ctx.io.interactive || args.switches.has('yes')) {
    ctx.io.err('  Not allowed: pass --direct-sign-in to allow it.');
    return false;
  }
  const answer = await ctx.io.ask('Allow it its own sign-in page? (yes/no)', 'no');
  return ['y', 'yes'].includes(answer.toLowerCase());
}

/** The port a flag gives, as a whole number the server can listen on. */
function portOf(value: string, flag: string): number {
  const port = Number(value);
  if (!/^[0-9]+$/.test(value) || port < 1 || port > 65535)
    throw new Refused(`--${flag} takes a port, from 1 to 65535.`);
  return port;
}

/**
 * `sv app add NAME --container` (operator-cli §4.2): an app of one service, `app`, from an image and the HTTP port it listens on. Anything
 * more is written in `suite.yml`, which every command checks. The file is checked as it would be before anything is written.
 */
async function addContainer(
  ctx: Context,
  file: SuiteFile,
  name: string,
  args: Parsed,
): Promise<void> {
  const image = args.values.get('image');
  const written = args.values.get('port');
  if (!image || !written)
    throw new Refused(
      'A container app needs --image REF and --port PORT, the HTTP port it listens on.',
    );
  const port = portOf(written, 'port');
  const health = args.values.get('health');
  const service: Service = {
    image,
    port,
    ...(args.lists.has('env') ? { env: envOf(args.lists.get('env')) } : {}),
    ...(args.lists.has('volume') ? { volumes: args.lists.get('volume') as string[] } : {}),
    ...(args.lists.has('publish') ? { publish: args.lists.get('publish') as string[] } : {}),
    ...(health === undefined ? {} : { health: { port, path: health } }),
  };
  const app: ContainerApp = {
    container: true,
    ...(args.values.has('host') ? { host: args.values.get('host') as string } : {}),
    services: { app: service },
  };
  const next = await commit(ctx, file, setApp(file, name, app));
  ctx.io.err(`Added ${name} as a container app at https://${containerHost(next, name, app)}.`);
  ctx.io.err(
    '  It gets no sign-in and no launcher entry: an external app beside it, with its addresses, gives it either.',
  );
  if (service.volumes)
    ctx.io.err('  No backup holds its volumes: sv backup keeps its databases, not these.');
  ctx.io.err('Run sv push and sv deploy to start it.');
}

const UPDATE = {
  image: 'value',
  manifest: 'value',
  env: 'list',
  'unset-env': 'list',
  name: 'value',
  redirect: 'list',
  'post-logout': 'list',
  'back-channel': 'value',
  'account-deleted': 'value',
  export: 'value',
  'key-return': 'value',
  'direct-return': 'value',
  scope: 'list',
  trusted: 'switch',
  untrusted: 'switch',
  'direct-sign-in': 'switch',
  'core-sign-in': 'switch',
  description: 'value',
  icon: 'value',
  'launch-url': 'value',
  show: 'switch',
  hide: 'switch',
  yes: 'switch',
  connections: 'value',
  host: 'value',
  service: 'value',
} as const;

async function update(ctx: Context, argv: string[]): Promise<void> {
  const args = parseArgs(argv, UPDATE);
  const [name] = positionals(args, 1, 'sv app update NAME [options]');
  const file = await SuiteFile.load(ctx.root);
  const suite = file.value;
  const current = suite.apps?.[name as string];
  if (!current)
    throw new Refused(`${name} is not an app in suite.yml.`, 'sv app list shows the apps.');
  const next: Record<string, unknown> = JSON.parse(JSON.stringify(current)) as Record<
    string,
    unknown
  >;

  const only = (allowed: boolean, flag: string, kinds: string) => {
    if (!allowed) throw new Refused(`--${flag} is for ${kinds}, and ${name} is not one.`);
  };
  const ext = isExternal(current);
  const box = isContainer(current);
  const given = (flag: string) => args.values.has(flag) || args.lists.has(flag);
  const changed: string[] = [];
  for (const flag of ['image', 'env', 'unset-env', 'connections'] as const) {
    if (given(flag)) only(!ext, flag, 'hosted apps and container apps');
  }
  if (given('manifest')) only(isHosted(current), 'manifest', 'hosted apps');
  for (const flag of ['host', 'service'] as const) {
    if (given(flag)) only(box, flag, 'container apps');
  }
  if (box) {
    for (const flag of ['description', 'icon', 'launch-url'] as const) {
      if (given(flag)) only(false, flag, 'apps with a launcher entry');
    }
    for (const flag of ['show', 'hide'] as const) {
      if (args.switches.has(flag)) only(false, flag, 'apps with a launcher entry');
    }
  }
  for (const flag of [
    'name',
    'redirect',
    'post-logout',
    'back-channel',
    'account-deleted',
    'export',
    'key-return',
    'direct-return',
    'scope',
  ] as const) {
    if (args.values.has(flag) || args.lists.has(flag)) only(ext, flag, 'external apps');
  }
  if (args.switches.has('trusted') || args.switches.has('untrusted'))
    only(ext, 'trusted', 'external apps');

  // Where the image and the environment are written: a hosted app's own entry, or one service of a container app.
  let target = next;
  if (box && (given('image') || given('env') || given('unset-env'))) {
    const services = (next.services ?? {}) as Record<string, Record<string, unknown>>;
    const names = Object.keys(services);
    const chosen = args.values.get('service') ?? (names.length === 1 ? names[0] : undefined);
    if (chosen === undefined)
      throw new Refused(
        `${name} has several services: say which with --service.`,
        `They are ${names.join(', ')}.`,
      );
    if (!Object.hasOwn(services, chosen))
      throw new Refused(`${chosen} is not a service of ${name}.`, `It has ${names.join(', ')}.`);
    target = services[chosen] as Record<string, unknown>;
  } else if (args.values.has('service')) {
    throw new Refused('--service goes with --image, --env or --unset-env.');
  }
  if (args.values.has('host')) {
    const host = args.values.get('host') as string;
    if (host === 'default') Reflect.deleteProperty(next, 'host');
    else next.host = host;
    changed.push('host');
  }

  if (args.values.has('image')) {
    target.image = args.values.get('image');
    changed.push('image');
  }
  if (args.values.has('manifest')) {
    next.manifest = args.values.get('manifest');
    changed.push('manifest');
  }
  if (args.values.has('connections')) {
    const value = args.values.get('connections') as string;
    if (value === 'default') Reflect.deleteProperty(next, 'connections');
    else if (/^[0-9]+$/.test(value) && Number(value) >= 2 && Number(value) <= 100)
      next.connections = Number(value);
    else throw new Refused('--connections takes a whole number from 2 to 100, or default.');
    changed.push('connections');
  }
  if (args.lists.has('env') || args.lists.has('unset-env')) {
    const env = {
      ...((target.env as Record<string, string> | undefined) ?? {}),
      ...envOf(args.lists.get('env')),
    };
    for (const variable of args.lists.get('unset-env') ?? []) Reflect.deleteProperty(env, variable);
    if (Object.keys(env).length > 0) target.env = env;
    else Reflect.deleteProperty(target, 'env');
    changed.push('env');
  }
  const setValue = (flag: string, key: string) => {
    const value = args.values.get(flag);
    if (value === undefined) return;
    next[key] = value;
    changed.push(flag);
  };
  const setList = (flag: string, key: string) => {
    const value = args.lists.get(flag);
    if (value === undefined) return;
    next[key] = value;
    changed.push(flag);
  };
  setValue('name', 'name');
  setList('redirect', 'redirect');
  setList('post-logout', 'postLogout');
  setValue('back-channel', 'backChannel');
  setValue('account-deleted', 'accountDeleted');
  setValue('export', 'export');
  setValue('key-return', 'keyReturn');
  setValue('direct-return', 'directReturn');
  setList('scope', 'scopes');
  for (const [flag, trusted] of [
    ['trusted', true],
    ['untrusted', false],
  ] as const) {
    if (args.switches.has(flag)) {
      next.trusted = trusted;
      changed.push(flag);
    }
  }
  for (const [flag, direct] of [
    ['direct-sign-in', true],
    ['core-sign-in', false],
  ] as const) {
    if (args.switches.has(flag)) {
      only(!box, flag, 'hosted apps and external apps');
      if (direct) next.directSignIn = true;
      else {
        Reflect.deleteProperty(next, 'directSignIn');
        Reflect.deleteProperty(next, 'directReturn');
      }
      changed.push(flag);
    }
  }
  const launcher: Record<string, unknown> = {
    ...((next.launcher as Record<string, unknown> | undefined) ?? {}),
  };
  for (const [flag, key] of [
    ['description', 'description'],
    ['icon', 'icon'],
    ['launch-url', 'launchUrl'],
  ] as const) {
    const value = args.values.get(flag);
    if (value !== undefined) {
      launcher[key] = value;
      changed.push(flag);
    }
  }
  for (const [flag, show] of [
    ['show', true],
    ['hide', false],
  ] as const) {
    if (args.switches.has(flag)) {
      launcher.show = show;
      changed.push(flag);
    }
  }
  if (Object.keys(launcher).length > 0) next.launcher = launcher;
  if (changed.length === 0)
    throw new Refused('Nothing to change.', 'Pass the option to change, such as --image.');

  if (isHosted(current)) {
    const hosted = next as unknown as HostedApp;
    const digest = args.values.has('image') ? await ctx.registry.digest(hosted.image) : undefined;
    const manifest = await readManifest(
      name as string,
      hosted,
      ctx.registry,
      suite.core.version,
      ctx.fetch,
      digest,
    );
    const problems = appEnvProblems(name as string, hosted, manifest);
    if (problems.length > 0) {
      throw new Refused(
        `That cannot be set:\n${problems.map((p) => `  ${p.at}: ${p.message}`).join('\n')}`,
      );
    }
  }
  const change = setApp(file, name as string, next as unknown as App);
  // The limits must still fit: checked against the file as it would be, before anything is written.
  if (changed.includes('connections')) await refuseOverBudget(ctx, file.preview(change));
  await commit(ctx, file, change);
  ctx.io.err(`Changed ${name}: ${changed.join(', ')}. Run sv push and sv deploy to apply it.`);
}

async function remove(ctx: Context, argv: string[]): Promise<void> {
  const args = parseArgs(argv, { purge: 'switch', 'yes-delete-data': 'value' });
  const [name] = positionals(args, 1, 'sv app remove NAME [--purge]');
  const file = await SuiteFile.load(ctx.root);
  const suite = file.value;
  if (!suite.apps || !((name as string) in suite.apps)) {
    throw new Refused(`${name} is not an app in suite.yml.`, 'sv app list shows the apps.');
  }
  const purge = args.switches.has('purge');
  if (purge) {
    const box = isContainer(suite.apps[name as string] as App);
    if (box)
      ctx.io.err(
        `No backup holds ${name}’s volumes, which this deletes: sv backup keeps its database, not these.`,
      );
    const typed =
      args.values.get('yes-delete-data') ??
      (ctx.io.interactive
        ? await askOrRefuse(
            ctx.io,
            `This deletes ${name}’s database, ${box ? 'volumes' : 'files'} and secrets for good. Type its name to confirm:`,
            '--yes-delete-data NAME',
          )
        : undefined);
    if (typed === undefined) {
      throw new Refused(
        '--purge deletes data, and there is no terminal to confirm in.',
        `Pass --yes-delete-data ${name}.`,
      );
    }
    if (typed !== name) throw new Refused('The name typed is not the app’s. Nothing was changed.');
  } else if (args.values.has('yes-delete-data')) {
    throw new Refused('--yes-delete-data goes with --purge.');
  }
  await commit(ctx, file, (doc) => {
    doc.deleteIn(['apps', name as string]);
    if (purge) {
      const purged = new Set(suite.purge ?? []);
      purged.add(name as string);
      doc.set('purge', doc.createNode([...purged]));
    }
    if (Object.keys((doc.toJS() as Suite).apps ?? {}).length === 0) doc.delete('apps');
  });
  ctx.io.err(
    purge
      ? `Removed ${name}, and recorded that its data goes at the next deployment.`
      : `Removed ${name}. Its data stays on the server; sv app remove ${name} --purge is what deletes it.`,
  );
}

async function list(ctx: Context, argv: string[]): Promise<void> {
  const args = parseArgs(argv, { json: 'switch' });
  positionals(args, 0, 'sv app list [--json]');
  const suite = (await SuiteFile.load(ctx.root)).value;
  const rows = Object.entries(suite.apps ?? {}).map(([name, app]) =>
    isExternal(app)
      ? { name, kind: 'external', displayName: app.name, redirect: app.redirect, address: null }
      : isContainer(app)
        ? {
            name,
            kind: 'container',
            services: Object.fromEntries(
              Object.entries(app.services).map(([service, { image }]) => [service, image]),
            ),
            address: `https://${containerHost(suite, name, app)}`,
          }
        : { name, kind: 'hosted', image: app.image, address: `https://${name}.${suite.domain}` },
  );
  if (args.switches.has('json')) {
    ctx.io.out(JSON.stringify({ apps: rows }, null, 2));
    return;
  }
  if (rows.length === 0) ctx.io.out('No apps. sv app add adds one.');
  for (const row of rows) {
    ctx.io.out(
      'image' in row
        ? `${row.name}\thosted\t${row.address}\t${row.image}`
        : 'services' in row
          ? `${row.name}\tcontainer\t${row.address}\t${Object.values(row.services ?? {}).join(', ')}`
          : `${row.name}\texternal\t${row.displayName}`,
    );
  }
}

/** `sv app ...` (operator-cli §4.2). These change files and nothing else; `show` needs the server and comes with deploying. */
export async function app(ctx: Context, argv: string[]): Promise<void> {
  const [verb, ...rest] = argv;
  switch (verb) {
    case 'add':
      return add(ctx, rest);
    case 'update':
      return update(ctx, rest);
    case 'remove':
      return remove(ctx, rest);
    case 'list':
      return list(ctx, rest);
    case 'show':
      return appShow(ctx, rest);
    default:
      throw new Refused('Usage: sv app add|update|remove|list|show');
  }
}
