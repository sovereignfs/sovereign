import {
  CoreApiError as ApiClientError,
  createCoreClient,
  operations,
  type InstanceBranding,
  type Operations,
} from '@sovereignfs/api-client';
import { Auth } from './auth';
import type { DirectCalls } from './direct';
import { CoreApiError, ConfigurationError, SessionEndedError } from './errors';
import { Instance } from './instance';
import { readSettings, type SettingsSource } from './settings';
import type { SessionStore } from './session';
import { TokenManager, type ActorKey, type TokenStore } from './tokens';
import { Transport, type Environment, type Logger } from './transport';

/** A person an app calls core as: what `getSession` returns has a `sub`, and so does `{ sub }`. */
export type Person = { readonly sub: string };

type Name = keyof Operations;
type Answer<K extends Name> = Operations[K]['response'];
type Request<K extends Name> = Operations[K]['request'];

/** The Directory (sdk §8): finding people on the instance. Needs the `directory` scope. */
export interface DirectoryApi {
  searchUsers(
    request: NonNullable<Request<'searchDirectoryUsers'>>['query'],
  ): Promise<Answer<'searchDirectoryUsers'>>;
  resolveUsers(
    request: NonNullable<Request<'resolveDirectoryUsers'>>['body'],
  ): Promise<Answer<'resolveDirectoryUsers'>>;
  findUserByEmail(
    request: NonNullable<Request<'findDirectoryUserByEmail'>>['query'],
  ): Promise<Answer<'findDirectoryUserByEmail'>>;
}

/** A person's notifications from this app (sdk §8, core-app §4.1): the ones the app sent them, never another app's. */
export interface NotificationsApi {
  list(
    request?: NonNullable<Request<'listNotifications'>>['query'],
  ): Promise<Answer<'listNotifications'>>;
  markRead(id: string): Promise<Answer<'markNotificationRead'>>;
  markAllRead(): Promise<Answer<'markAllNotificationsRead'>>;
  dismiss(id: string): Promise<Answer<'dismissNotification'>>;
  dismissAll(): Promise<Answer<'dismissAllNotifications'>>;
}

/**
 * The person's keys and other people's public keys for this app (sdk §8, core-app §5.7): what the app's page needs to share a
 * document and to open one shared with the person. Needs the `keys` scope. Public keys and wrapped keys only.
 */
export interface KeysApi {
  /** The person's own keys for this app; a `CoreApiError` with status 404 until they have opened it once. */
  me(): Promise<Answer<'getMyKeys'>>;
  /** Another person's public keys for this app; a 404 when they have not opened it. */
  person(sub: string): Promise<Answer<'getPersonKeys'>>;
  /**
   * The person's key vault, for the app's own sign-in page (sdk §9.10, core-app §5.7): wrapped records only, answered just after a direct
   * sign-in and refused (`sign_in_again`) at any other time. `directVault` in the page is what reads them.
   */
  readonly vault: {
    read(): Promise<Answer<'getMyVault'>>;
    setUp(body: NonNullable<Request<'setUpMyVault'>>['body']): Promise<Answer<'setUpMyVault'>>;
    keepKit(body: NonNullable<Request<'keepMyKit'>>['body']): Promise<Answer<'keepMyKit'>>;
    putApp(body: NonNullable<Request<'putMyAppKeys'>>['body']): Promise<Answer<'putMyAppKeys'>>;
    /** After a reset, once the page opened the keys with the recovery kit. */
    replacePassword(
      body: NonNullable<Request<'replaceMyPasswordWay'>>['body'],
    ): Promise<Answer<'replaceMyPasswordWay'>>;
  };
}

/**
 * The apps the person may open on the instance (sdk §8, core-app §3.8), for the app's own launcher: the launcher's list, with only a
 * tile's fields. Any of the person's tokens will do; no scope of its own is asked for.
 */
export interface AppsApi {
  list(): Promise<Answer<'listMyApps'>>;
}

/** What an app can do as a person. */
export interface PersonClient {
  readonly directory: DirectoryApi;
  readonly notifications: NotificationsApi;
  readonly keys: KeysApi;
  readonly apps: AppsApi;
}

/** What an app can do as itself, with no person (sdk §4): tell a person something. */
export interface AppClient {
  readonly notifications: {
    /** Sends a notification. Accepted whether or not the person receives it: core says nothing of them. */
    send(
      message: NonNullable<Request<'sendNotification'>>['body'],
    ): Promise<Answer<'sendNotification'>>;
  };
  readonly email: EmailApi;
  readonly activity: ActivityApi;
  /** Core's calls for an app that shows its own sign-in page (sdk §9.10). `auth.directSignIn` is made of them. */
  readonly signIn: DirectCalls;
}

/** What an app can say to a person by email, as itself (sdk §8, core-app §4.2). */
export interface EmailApi {
  /**
   * Emails a person named by `sub`, in the instance's own template, without being given their address. Accepted whether or not
   * the person receives it: core says nothing of them or their address, and never reports delivery. An instance without mail does
   * not list `email`, and this raises `NotSupportedError` without sending.
   */
  sendToUser(message: NonNullable<Request<'sendEmail'>>['body']): Promise<Answer<'sendEmail'>>;
}

/** What an app can note about a person, as itself (sdk §8, core-app §4.3). */
export interface ActivityApi {
  /**
   * Records one line about something the app did for a person named by `sub`, in the person's own activity page in core. Accepted
   * whether or not it is kept: core says nothing of the person. There is no way to read it back, as the app or as the person.
   */
  log(entry: NonNullable<Request<'logActivity'>>['body']): Promise<Answer<'logActivity'>>;
}

/** What anyone can ask, with no token. */
export interface InstanceApi {
  getBranding(): Promise<InstanceBranding>;
}

/** Addresses of core's own pages for a person, which the SDK offers and has no call for (sdk §9). */
export interface Links {
  readonly profile: string;
  readonly security: string;
  readonly preferences: string;
  readonly connectedApps: string;
  readonly deleteAccount: string;
}

export interface Sovereign {
  /** Calls made as this person, with their token. Needs a token store. */
  as(person: Person): PersonClient;
  /** Calls made as the app itself. It never holds a person's token. */
  readonly app: AppClient;
  /** Public calls. */
  readonly instance: InstanceApi;
  /** Signing people in, their sessions, and signing out (sdk §9). Needs a session store. */
  readonly auth: Auth;
  /** Core's own pages for a person. */
  readonly links: Links;
}

export type SovereignOptions = SettingsSource & {
  /** Where a person's refresh token is kept (sdk §5.1). Needed to call as a person. */
  tokenStore?: TokenStore;
  /** Where the app's sessions are kept (sdk §9.1). Needed to sign people in. */
  sessionStore?: SessionStore;
  /** What the app asks to see when it signs a person in. `openid profile email offline_access` unless changed. */
  scopes?: string[];
  /** The app's callback path, which must be registered with core. `/auth/callback` unless changed. */
  redirectPath?: string;
  /** Where core returns a person after they sign out, which must be registered with core. `/` unless changed. */
  postLogoutPath?: string;
  /** How long a session lasts at most, in seconds. Thirty days unless changed. */
  sessionSeconds?: number;
  /**
   * How often a person's session in the app is checked against core, in seconds: past it, the next page they open goes through core
   * with `prompt=none`, which costs nothing while their core session lives and signs them in again when it does not (sdk §9.7). Not
   * checked unless set; the template sets an hour.
   */
  checkEverySeconds?: number;
  /** Each request's timeout. 5 seconds unless changed. */
  timeoutMs?: number;
  /** Told the operation, status and duration of each request, and nothing else. */
  logger?: Logger;
  /** `fetch`, when the runtime has none or a test supplies its own. */
  fetch?: typeof fetch;
  /** The clock, sleep and chance, for a test. */
  environment?: Environment;
};

/** The capability each operation belongs to, which the instance document says is served (sdk §7). */
const CAPABILITY: Partial<Record<Name, string>> = {
  searchDirectoryUsers: 'directory',
  resolveDirectoryUsers: 'directory',
  findDirectoryUserByEmail: 'directory',
  getMyKeys: 'keys',
  getPersonKeys: 'keys',
  getMyVault: 'keys',
  setUpMyVault: 'keys',
  keepMyKit: 'keys',
  putMyAppKeys: 'keys',
  listMyApps: 'apps',
  sendNotification: 'notifications',
  sendEmail: 'email',
  logActivity: 'activity',
  listNotifications: 'notifications',
  markNotificationRead: 'notifications',
  markAllNotificationsRead: 'notifications',
  dismissNotification: 'notifications',
  dismissAllNotifications: 'notifications',
  startDirectSignIn: 'sign-in',
  continueDirectSignIn: 'sign-in',
  startDirectPasskey: 'sign-in',
  answerDirectPasskey: 'sign-in',
  checkDirectSession: 'sign-in',
  endDirectSession: 'sign-in',
  getDirectSignInOptions: 'sign-in',
  signUpDirectly: 'sign-in',
  sendDirectVerification: 'sign-in',
  confirmDirectVerification: 'sign-in',
  sendDirectReset: 'sign-in',
  readDirectResetLink: 'sign-in',
  confirmDirectReset: 'sign-in',
  changeDirectPassword: 'sign-in',
};

/** Calls made with the app's own ID and secret, and no token (core-app §3.6.7). */
const BY_SECRET = new Set<Name>([
  'startDirectSignIn',
  'continueDirectSignIn',
  'startDirectPasskey',
  'answerDirectPasskey',
  'checkDirectSession',
  'endDirectSession',
  'getDirectSignInOptions',
  'signUpDirectly',
  'sendDirectVerification',
  'confirmDirectVerification',
  'sendDirectReset',
  'readDirectResetLink',
  'confirmDirectReset',
  'changeDirectPassword',
]);

/**
 * Makes the SDK's client (sdk §2). It reads its settings and makes no network call, so an app starts while core is down.
 * Make one per process.
 */
export function createSovereign(options: SovereignOptions): Sovereign {
  const settings = readSettings(options);
  const transport = new Transport({
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    ...(options.logger ? { logger: options.logger } : {}),
    ...(options.environment ? { environment: options.environment } : {}),
  });
  const tokens = new TokenManager({
    transport,
    coreUrl: settings.coreUrl,
    clientId: settings.clientId,
    clientSecret: settings.clientSecret,
    store: options.tokenStore,
  });
  const instance = new Instance(transport, settings.coreUrl);
  let auth: Auth | undefined;
  // HTTP Basic, each part form-encoded first (RFC 6749 §2.3.1).
  const basic = `Basic ${btoa(
    `${encodeURIComponent(settings.clientId)}:${encodeURIComponent(settings.clientSecret)}`,
  )}`;
  const pageOf = (path: string) => new URL(path, settings.coreUrl).toString();

  /**
   * One call to core as an actor, or as nobody. When core says a person's session is over (`SessionEndedError` with `byCore`),
   * the person's sessions in the app end here, and their dead refresh token is forgotten, so the app stops acting for them
   * and their next request signs in again (sdk §9.1).
   */
  async function execute<K extends Name>(
    actor: ActorKey | undefined,
    name: K,
    request: Request<K>,
  ): Promise<Answer<K>> {
    try {
      return await executeOnce(actor, name, request);
    } catch (error) {
      if (error instanceof SessionEndedError && error.byCore && actor?.kind === 'person') {
        await options.sessionStore?.deleteMatching({ sub: actor.sub });
        await options.tokenStore?.delete?.(actor.sub);
      }
      throw error;
    }
  }

  /** One call to core as an actor, or as nobody, with the specification's rules for tokens, failure and version support. */
  async function executeOnce<K extends Name>(
    actor: ActorKey | undefined,
    name: K,
    request: Request<K>,
  ): Promise<Answer<K>> {
    const deadline = transport.deadline();
    const operation = operations[name];
    const capability = CAPABILITY[name];
    if (capability) await instance.require(capability, deadline);

    for (let attempt = 0; ; attempt += 1) {
      const token = actor ? await tokens.token(actor, deadline) : undefined;
      const core = createCoreClient({
        baseUrl: settings.coreUrl,
        ...(token ? { token } : {}),
        fetch: (input, init) =>
          transport.send(input, BY_SECRET.has(name) ? withHeader(init, basic) : (init ?? {}), {
            operation: name,
            safeToRepeat: operation.safeToRepeat,
            deadline,
          }),
      });
      try {
        const call = core[name] as (given?: Request<K>) => Promise<Answer<K>>;
        return await call(request);
      } catch (error) {
        if (!(error instanceof ApiClientError)) throw error;
        if (error.status === 404) instance.forget();
        if (error.status === 401 && actor) {
          // The token may have been revoked or rotated away: forget it, and try once with a new one.
          tokens.discard(actor);
          if (attempt === 0) continue;
          if (actor.kind === 'person') {
            throw new SessionEndedError(
              'Core refused this person’s token twice. They must sign in again.',
              { byCore: true },
            );
          }
        }
        throw new CoreApiError(error.status, error.code, error.message, error.retryAfter);
      }
    }
  }

  const directory = (actor: ActorKey): DirectoryApi => ({
    searchUsers: (query) => execute(actor, 'searchDirectoryUsers', { query }),
    resolveUsers: (body) => execute(actor, 'resolveDirectoryUsers', { body }),
    findUserByEmail: (query) => execute(actor, 'findDirectoryUserByEmail', { query }),
  });

  const keys = (actor: ActorKey): KeysApi => ({
    me: () => execute(actor, 'getMyKeys', undefined),
    person: (sub) => execute(actor, 'getPersonKeys', { params: { sub } }),
    vault: {
      read: () => execute(actor, 'getMyVault', undefined),
      setUp: (body) => execute(actor, 'setUpMyVault', { body }),
      keepKit: (body) => execute(actor, 'keepMyKit', { body }),
      putApp: (body) => execute(actor, 'putMyAppKeys', { body }),
      replacePassword: (body) => execute(actor, 'replaceMyPasswordWay', { body }),
    },
  });

  const apps = (actor: ActorKey): AppsApi => ({
    list: () => execute(actor, 'listMyApps', undefined),
  });

  const notifications = (actor: ActorKey): NotificationsApi => ({
    list: (query) => execute(actor, 'listNotifications', query === undefined ? {} : { query }),
    markRead: (id) => execute(actor, 'markNotificationRead', { params: { id } }),
    markAllRead: () => execute(actor, 'markAllNotificationsRead', undefined),
    dismiss: (id) => execute(actor, 'dismissNotification', { params: { id } }),
    dismissAll: () => execute(actor, 'dismissAllNotifications', undefined),
  });

  const signIn: DirectCalls = {
    start: (body) => execute(undefined, 'startDirectSignIn', { body }),
    secondStep: (body) => execute(undefined, 'continueDirectSignIn', { body }),
    startPasskey: (body) => execute(undefined, 'startDirectPasskey', { body }),
    answerPasskey: (body) => execute(undefined, 'answerDirectPasskey', { body }),
    check: (sid) => execute(undefined, 'checkDirectSession', { body: { sid } }),
    end: (sid) => execute(undefined, 'endDirectSession', { body: { sid } }),
    options: () => execute(undefined, 'getDirectSignInOptions', undefined),
    signUp: (body) => execute(undefined, 'signUpDirectly', { body }),
    sendVerification: (body) => execute(undefined, 'sendDirectVerification', { body }),
    verify: (body) => execute(undefined, 'confirmDirectVerification', { body }),
    sendReset: (body) => execute(undefined, 'sendDirectReset', { body }),
    resetLink: (body) => execute(undefined, 'readDirectResetLink', { body }),
    reset: (body) => execute(undefined, 'confirmDirectReset', { body }),
    changePassword: (body) => execute(undefined, 'changeDirectPassword', { body }),
  };

  return {
    as(person) {
      if (typeof person?.sub !== 'string' || person.sub === '') {
        throw new ConfigurationError('A person needs a sub: pass the session or { sub }.');
      }
      if (!options.tokenStore) {
        throw new ConfigurationError(
          'Calling as a person needs a token store: pass tokenStore when creating the client.',
        );
      }
      const actor: ActorKey = { kind: 'person', sub: person.sub };
      return {
        directory: directory(actor),
        notifications: notifications(actor),
        keys: keys(actor),
        apps: apps(actor),
      };
    },
    app: {
      notifications: {
        send: (message) => execute({ kind: 'app' }, 'sendNotification', { body: message }),
      },
      email: {
        sendToUser: (message) => execute({ kind: 'app' }, 'sendEmail', { body: message }),
      },
      activity: {
        log: (entry) => execute({ kind: 'app' }, 'logActivity', { body: entry }),
      },
      signIn,
    },
    get auth() {
      if (!options.sessionStore) {
        throw new ConfigurationError(
          'Signing people in needs a session store: pass sessionStore when creating the client.',
        );
      }
      const every = options.checkEverySeconds;
      if (every !== undefined && (!Number.isInteger(every) || every < 1)) {
        throw new ConfigurationError(
          'checkEverySeconds must be a whole number of seconds, 1 or more.',
        );
      }
      auth ??= new Auth({
        appUrl: settings.appUrl,
        coreUrl: settings.coreUrl,
        clientId: settings.clientId,
        clientSecret: settings.clientSecret,
        transport,
        direct: signIn,
        forgetToken: (sub) => tokens.discard({ kind: 'person', sub }),
        sessionStore: options.sessionStore,
        tokenStore: options.tokenStore,
        scopes: options.scopes ?? ['openid', 'profile', 'email', 'offline_access'],
        redirectPath: options.redirectPath ?? '/auth/callback',
        postLogoutPath: options.postLogoutPath ?? '/',
        sessionSeconds: options.sessionSeconds,
        checkEverySeconds: options.checkEverySeconds,
      });
      return auth;
    },
    links: {
      profile: pageOf('/profile'),
      security: pageOf('/security'),
      preferences: pageOf('/preferences'),
      connectedApps: pageOf('/connected-apps'),
      deleteAccount: pageOf('/delete-account'),
    },
    instance: {
      getBranding: () => instance.branding(transport.deadline()),
    },
  };
}

function withHeader(init: RequestInit | undefined, authorization: string): RequestInit {
  const headers = new Headers(init?.headers);
  headers.set('authorization', authorization);
  return { ...init, headers };
}
