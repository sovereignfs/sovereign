import type { Database } from '@sovereignfs/database';
import type {
  DirectOutcome,
  DirectPasswordChange,
  DirectSignInOptions,
  DirectSignUpOptions,
  KeysApi,
  User,
} from '@sovereignfs/sdk';
import type { BetterAuthPlugin, GenericEndpointContext } from 'better-auth';
import { APIError, createAuthEndpoint, getIP, getSessionFromCtx } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { accountFor, readSignIn, text } from './sign-ins.js';

type SignedInDirectly = Extract<DirectOutcome, { outcome: 'signed-in' }>;

/** What the plugin and its helpers need of the app's SDK instance (`createSovereign`). */
export type DirectSteps = {
  auth: {
    directSignIn(options: DirectSignInOptions): Promise<DirectOutcome>;
    directSecondStep(options: {
      continuation: string;
      method: 'totp' | 'backup-code';
      code: string;
    }): Promise<Exclude<DirectOutcome, { outcome: 'second-step' }>>;
    checkSession(sid: string): Promise<{ claims: Record<string, unknown>; user: User } | null>;
    endSession(sid: string): Promise<boolean>;
    directPasskey(options: {
      replaces?: string;
      device?: { userAgent?: string; ipAddress?: string };
    }): Promise<{ continuation: string; challenge: string; rpId: string }>;
    directPasskeyAnswer(options: {
      continuation: string;
      response: object;
    }): Promise<Exclude<DirectOutcome, { outcome: 'second-step' }>>;
    directOptions(): Promise<object>;
    directSignUp(
      options: DirectSignUpOptions,
    ): Promise<DirectOutcome | { outcome: 'verify-email' }>;
    directSendLink(kind: 'verify' | 'reset', email: string): Promise<void>;
    directVerify(token: string): Promise<void>;
    directResetLink(token: string): Promise<{ email: string; hasKeys: boolean }>;
    directReset(options: { token: string; signInValue: string }): Promise<void>;
    directChangePassword(options: DirectPasswordChange): Promise<DirectOutcome>;
  };
  /** For an app that uses encryption: its page opens the person's key through here (core-app §5.7). */
  as(person: { sub: string }): { keys: Pick<KeysApi, 'vault'> };
  instance: { getBranding(): Promise<{ name: string; instanceId?: string }> };
};

export type DirectSignInPluginOptions = { sovereign: DirectSteps; database: Database };

/** The cookie that carries the sealed second step, signed, as long as core keeps its half. */
const STEP_COOKIE = 'sv_direct_step';
const PASSKEY_COOKIE = 'sv_direct_passkey';
const STEP_SECONDS = 10 * 60;

/** How long after asking core about a session, and getting no answer, it is asked again. */
export const ASK_AGAIN_MS = 60_000;
/** How long a session goes on with no answer from core: core ends one after seven days without use. */
const WITHOUT_AN_ANSWER_MS = 6 * 24 * 60 * 60 * 1000;

const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;
const statusOf = (error: unknown) => (error as { status?: unknown } | null)?.status;

/** Core's refusal in better-auth's words, so the same forms read it. Nothing that was sent is ever in it. */
function refusal(error: unknown, step: 'password' | 'code' | 'form'): APIError {
  const refuse = (
    status: ConstructorParameters<typeof APIError>[0],
    code: string,
    message: string,
  ) => new APIError(status, { code, message });
  switch (codeOf(error)) {
    case 'access_denied':
      if (step === 'form') return refuse('BAD_REQUEST', 'INVALID_PASSWORD', 'Invalid password');
      return step === 'password'
        ? refuse('UNAUTHORIZED', 'INVALID_EMAIL_OR_PASSWORD', 'Invalid email or password')
        : refuse('UNAUTHORIZED', 'INVALID_CODE', 'Invalid code');
    case 'continuation_expired':
      return refuse('UNAUTHORIZED', 'INVALID_TWO_FACTOR_COOKIE', 'This sign-in took too long.');
    case 'account_deactivated':
      return refuse('FORBIDDEN', 'ACCOUNT_DEACTIVATED', 'This account is deactivated.');
    case 'email_not_verified':
      return refuse('FORBIDDEN', 'EMAIL_NOT_VERIFIED', 'The email address is not verified yet.');
    case 'sign_up_closed':
      return refuse('UNPROCESSABLE_ENTITY', 'INVITE_REQUIRED', 'Sign-up needs an invitation.');
    case 'conflict':
      return refuse('UNPROCESSABLE_ENTITY', 'USER_ALREADY_EXISTS', 'That address has an account.');
    case 'link_expired':
      return refuse('BAD_REQUEST', 'INVALID_TOKEN', 'This link no longer works.');
    case 'email_unavailable':
      return refuse('SERVICE_UNAVAILABLE', 'EMAIL_NOT_AVAILABLE', 'Email is not set up.');
    case 'sign_in_again':
      return refuse('FORBIDDEN', 'SIGN_IN_AGAIN', 'Sign in again first.');
    case 'rate_limited':
      return refuse('TOO_MANY_REQUESTS', 'CORE_LIMITED', 'Too many tries. Wait, then try again.');
    case 'invalid_request':
      return refuse('BAD_REQUEST', 'INVALID_REQUEST', 'The sign-in was not asked for correctly.');
    default:
      // The waiting sign-in could not be opened: changed, or sealed under a secret since replaced.
      return step === 'code' && (error as { name?: unknown } | null)?.name === 'SignInError'
        ? refuse('UNAUTHORIZED', 'INVALID_TWO_FACTOR_COOKIE', 'This sign-in took too long.')
        : refuse('SERVICE_UNAVAILABLE', 'CORE_UNAVAILABLE', 'Sovereign could not be reached.');
  }
}

/** The app may not do this at this core, by its operator's choice or the core's age: the ordinary way in still works. */
const notAllowed = (error: unknown) =>
  codeOf(error) === 'direct_sign_in_off' ||
  (error as { name?: unknown } | null)?.name === 'NotSupportedError';

/** One refusal for every passkey that does not hold, as better-auth's own. */
const notThatPasskey = () =>
  new APIError('UNAUTHORIZED', {
    code: 'AUTHENTICATION_FAILED',
    message: 'That passkey cannot sign in here.',
  });

/** Only the app's own pages sign anyone in: a request with no origin, or another's, is refused even when it carries no cookie. */
function fromThisApp(ctx: GenericEndpointContext): void {
  const origin = ctx.request?.headers.get('origin');
  if (!origin || !ctx.context.isTrustedOrigin(origin, { allowRelativePaths: false })) {
    throw new APIError('FORBIDDEN', { code: 'INVALID_ORIGIN', message: 'Not from this app.' });
  }
}

/**
 * Core's accounts on the app's own sign-in page (auth.md §8.3): `POST /api/auth/sv/direct/sign-in` and `/second-step`, which the forms of
 * `./client` call through `directSignInClient`, with the account's other forms beside them (`/sign-up`, `/verification`, `/reset`,
 * `/password`), `/sv/direct/vault` for `directVault` in the page, and `GET /sv/direct/instance`, what the page needs of core (its name,
 * the salt the sign-in value is made with). Used beside `sovereignSignIn`, which stays the way for `continue-on-core`, and refused beside accounts of
 * the app's own: one page could not say which account a password belongs to. The app's server never receives a password, and keeps and
 * logs nothing of what it passes on.
 */
export function directSignIn({ sovereign, database }: DirectSignInPluginOptions) {
  /** The person is signed in at core: the app's own session for them, new each time, in place of the one this browser had. */
  async function open(ctx: GenericEndpointContext, signedIn: SignedInDirectly) {
    const abandon = () => sovereign.auth.endSession(signedIn.sid).catch(() => false);
    const email = text(signedIn.claims.email);
    const account = email ? await accountFor(ctx, signedIn, email) : undefined;
    if (!account || 'refused' in account) {
      await abandon();
      throw new APIError('FORBIDDEN', {
        code: account ? account.refused.toUpperCase() : 'SOVEREIGN_EMAIL',
        message: 'This account cannot sign in to this app.',
      });
    }
    const previous = await getSessionFromCtx(ctx);
    let session;
    try {
      session = await ctx.context.internalAdapter.createSession(account.userId);
    } catch (error) {
      // The preset's gate refused the session (a deactivated account of the app's).
      await abandon();
      throw error;
    }
    const user = await ctx.context.internalAdapter.findUserById(account.userId);
    if (!session || !user) {
      await abandon();
      throw new APIError('INTERNAL_SERVER_ERROR', { message: 'The session could not be opened.' });
    }
    const now = Date.now();
    await database.run(
      'insert into sv_core_sign_ins (session_id, sub, sid, id_token, checked_at, direct, asked_at) values (?, ?, ?, ?, ?, 1, ?)',
      [session.id, signedIn.sub, signedIn.sid, signedIn.idToken ?? null, now, now],
    );
    if (previous) {
      // Core ended the same person's direct session itself (`replaces`); another person's is ended here.
      const before = await readSignIn(database, previous.session.id);
      if (before?.direct && before.sid && before.sub !== signedIn.sub) {
        await sovereign.auth.endSession(before.sid).catch(() => false);
      }
      await ctx.context.internalAdapter.deleteSession(previous.session.token);
    }
    const name = text(signedIn.claims.name);
    if (name && name !== user.name) {
      await ctx.context.internalAdapter.updateUser(user.id, { name });
    }
    await setSessionCookie(ctx, { session, user });
    return ctx.json({ user: { id: user.id, name: name ?? user.name, email: user.email } });
  }

  const routes = {
    directInstance: createAuthEndpoint(
      '/sv/direct/instance',
      { method: 'GET', metadata: { isAction: false } },
      async (ctx) => {
        ctx.setHeader('cache-control', 'no-store');
        let instance;
        try {
          instance = await sovereign.instance.getBranding();
        } catch (error) {
          throw refusal(error, 'password');
        }
        return ctx.json({ name: instance.name, instanceId: instance.instanceId ?? null });
      },
    ),
    directSignIn: createAuthEndpoint(
      '/sv/direct/sign-in',
      { method: 'POST', metadata: { isAction: false } },
      async (ctx) => {
        fromThisApp(ctx);
        const body = (ctx.body ?? {}) as Record<string, unknown>;
        const email = text(body.email);
        const signInValue = text(body.password);
        if (!email || !signInValue) throw refusal({ code: 'access_denied' }, 'password');
        const current = await getSessionFromCtx(ctx);
        const before = current ? await readSignIn(database, current.session.id) : undefined;
        let answer;
        try {
          answer = await sovereign.auth.directSignIn({
            email,
            signInValue,
            device: deviceOf(ctx),
            ...(before?.direct && before.sid ? { replaces: before.sid } : {}),
          });
        } catch (error) {
          if (notAllowed(error)) return ctx.json({ continueOnCore: true });
          // Not a sign-in value: answered as a wrong password, as everywhere (rule 1).
          throw refusal(error instanceof TypeError ? { code: 'access_denied' } : error, 'password');
        }
        if (answer.outcome === 'continue-on-core') return ctx.json({ continueOnCore: true });
        if (answer.outcome === 'signed-in') return open(ctx, answer);
        const cookie = ctx.context.createAuthCookie(STEP_COOKIE, { maxAge: STEP_SECONDS });
        await ctx.setSignedCookie(
          cookie.name,
          answer.continuation,
          ctx.context.secret,
          cookie.attributes,
        );
        return ctx.json({ twoFactorRedirect: true, methods: answer.methods });
      },
    ),
    directSecondStep: createAuthEndpoint(
      '/sv/direct/second-step',
      { method: 'POST', metadata: { isAction: false } },
      async (ctx) => {
        fromThisApp(ctx);
        const body = (ctx.body ?? {}) as Record<string, unknown>;
        const cookie = ctx.context.createAuthCookie(STEP_COOKIE);
        const continuation = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
        if (!continuation) throw refusal({ code: 'continuation_expired' }, 'code');
        const over = () => ctx.setCookie(cookie.name, '', { ...cookie.attributes, maxAge: 0 });
        const code = text(body.code);
        const method = body.method === 'backup-code' ? 'backup-code' : 'totp';
        if (!code || code.length < 6 || code.length > 64)
          throw refusal({ code: 'access_denied' }, 'code');
        let answer;
        try {
          answer = await sovereign.auth.directSecondStep({ continuation, method, code });
        } catch (error) {
          if (notAllowed(error)) {
            over();
            return ctx.json({ continueOnCore: true });
          }
          throw refusal(error, 'code');
        }
        over();
        if (answer.outcome === 'continue-on-core') return ctx.json({ continueOnCore: true });
        return open(ctx, answer);
      },
    ),
  };

  const deviceOf = (ctx: GenericEndpointContext) => {
    const userAgent = ctx.request?.headers.get('user-agent')?.slice(0, 512);
    const ipAddress = ctx.request ? getIP(ctx.request, ctx.context.options) : null;
    return { ...(userAgent ? { userAgent } : {}), ...(ipAddress ? { ipAddress } : {}) };
  };
  /** One of the account's other forms: from this app's page only, with core's refusal in the words the forms read. */
  const form = <const Path extends string>(
    path: Path,
    run: (ctx: GenericEndpointContext, body: Record<string, unknown>) => Promise<unknown>,
  ) =>
    createAuthEndpoint(path, { method: 'POST', metadata: { isAction: false } }, async (ctx) => {
      fromThisApp(ctx);
      ctx.setHeader('cache-control', 'no-store');
      try {
        return await run(ctx, (ctx.body ?? {}) as Record<string, unknown>);
      } catch (error) {
        if (error instanceof APIError) throw error;
        if (notAllowed(error)) return ctx.json({ continueOnCore: true });
        // Not a sign-in value: the page is not one of ours.
        throw refusal(error instanceof TypeError ? { code: 'invalid_request' } : error, 'form');
      }
    });
  const needed = (body: Record<string, unknown>, field: string): string => {
    const value = text(body[field]);
    if (!value) throw refusal({ code: 'invalid_request' }, 'form');
    return value;
  };

  const forms = {
    directOptions: createAuthEndpoint(
      '/sv/direct/options',
      { method: 'GET', metadata: { isAction: false } },
      async (ctx) => {
        ctx.setHeader('cache-control', 'no-store');
        try {
          return ctx.json(await sovereign.auth.directOptions());
        } catch (error) {
          throw refusal(error, 'form');
        }
      },
    ),
    directPasskey: form('/sv/direct/passkey', async (ctx) => {
      const current = await getSessionFromCtx(ctx);
      const before = current ? await readSignIn(database, current.session.id) : undefined;
      const { continuation, challenge, rpId } = await sovereign.auth.directPasskey({
        device: deviceOf(ctx),
        ...(before?.direct && before.sid ? { replaces: before.sid } : {}),
      });
      const cookie = ctx.context.createAuthCookie(PASSKEY_COOKIE, { maxAge: STEP_SECONDS });
      await ctx.setSignedCookie(cookie.name, continuation, ctx.context.secret, cookie.attributes);
      return ctx.json({ challenge, rpId });
    }),
    directPasskeyAnswer: form('/sv/direct/passkey/answer', async (ctx, body) => {
      const cookie = ctx.context.createAuthCookie(PASSKEY_COOKIE);
      const continuation = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
      // One answer for each challenge, whatever it comes to.
      ctx.setCookie(cookie.name, '', { ...cookie.attributes, maxAge: 0 });
      const { response } = body;
      if (!continuation || !response || typeof response !== 'object') throw notThatPasskey();
      let answer;
      try {
        answer = await sovereign.auth.directPasskeyAnswer({
          continuation,
          response: response as object,
        });
      } catch (error) {
        const code = codeOf(error);
        if (code === 'access_denied' || code === 'continuation_expired') throw notThatPasskey();
        throw error;
      }
      return answer.outcome === 'signed-in'
        ? open(ctx, answer)
        : ctx.json({ continueOnCore: true });
    }),
    directSignUp: form('/sv/direct/sign-up', async (ctx, body) => {
      if (body.agreedToTerms !== true) {
        throw new APIError('BAD_REQUEST', {
          code: 'TERMS_NOT_ACCEPTED',
          message:
            'You must accept the Terms of Service and the Privacy Policy to create an account.',
        });
      }
      const optional = (field: 'invite' | 'timezone' | 'locale') => {
        const value = text(body[field]);
        return value ? { [field]: value } : {};
      };
      const answer = await sovereign.auth.directSignUp({
        name: needed(body, 'name'),
        email: needed(body, 'email'),
        signInValue: needed(body, 'password'),
        agreedToTerms: true,
        ...optional('invite'),
        ...optional('timezone'),
        ...optional('locale'),
        device: deviceOf(ctx),
      });
      if (answer.outcome === 'signed-in') return open(ctx, answer);
      if (answer.outcome === 'continue-on-core') return ctx.json({ continueOnCore: true });
      return ctx.json({ token: null, user: { emailVerified: false } });
    }),
    directVerification: form('/sv/direct/verification', async (ctx, body) => {
      await sovereign.auth.directSendLink('verify', needed(body, 'email'));
      return ctx.json({ status: true });
    }),
    directVerify: form('/sv/direct/verification/confirm', async (ctx, body) => {
      await sovereign.auth.directVerify(needed(body, 'token'));
      return ctx.json({ status: true });
    }),
    directReset: form('/sv/direct/reset', async (ctx, body) => {
      await sovereign.auth.directSendLink('reset', needed(body, 'email'));
      return ctx.json({ status: true });
    }),
    directResetLink: form('/sv/direct/reset/link', async (ctx, body) =>
      ctx.json(await sovereign.auth.directResetLink(needed(body, 'token'))),
    ),
    directResetConfirm: form('/sv/direct/reset/confirm', async (ctx, body) => {
      await sovereign.auth.directReset({
        token: needed(body, 'token'),
        signInValue: needed(body, 'password'),
      });
      return ctx.json({ status: true });
    }),
    directPassword: form('/sv/direct/password', async (ctx, body) => {
      const current = await getSessionFromCtx(ctx);
      const signIn = current ? await readSignIn(database, current.session.id) : undefined;
      if (!signIn?.direct || !signIn.sid) throw refusal({ code: 'sign_in_again' }, 'form');
      const answer = await sovereign.auth.directChangePassword({
        sid: signIn.sid,
        signInValue: needed(body, 'password'),
        newSignInValue: needed(body, 'newPassword'),
        // Core checks what is in it; neither server can open it.
        ...(body.wayIn ? { wayIn: body.wayIn as { id: string; record: string } } : {}),
        device: deviceOf(ctx),
      });
      return answer.outcome === 'signed-in'
        ? open(ctx, answer)
        : ctx.json({ continueOnCore: true });
    }),
  };

  const vault = createAuthEndpoint(
    '/sv/direct/vault',
    { method: ['GET', 'POST'], metadata: { isAction: false } },
    async (ctx) => {
      ctx.setHeader('cache-control', 'no-store');
      if (ctx.method === 'POST') fromThisApp(ctx);
      const site = ctx.request?.headers.get('sec-fetch-site');
      if (site && site !== 'same-origin') throw new APIError('NOT_FOUND');
      const current = await getSessionFromCtx(ctx);
      const signIn = current ? await readSignIn(database, current.session.id) : undefined;
      if (!signIn?.direct) throw new APIError('UNAUTHORIZED', { message: 'Sign in first.' });
      const records = sovereign.as({ sub: signIn.sub }).keys.vault;
      const { op, ...body } = (ctx.body ?? {}) as Record<string, unknown>;
      try {
        if (ctx.method === 'GET') return ctx.json(await records.read());
        // Passed on as it came: core checks it, and neither server can open any of it.
        if (op === 'set-up') return ctx.json(await records.setUp(body as never));
        if (op === 'keep-kit') return ctx.json(await records.keepKit(body as never));
        if (op === 'put-app') return ctx.json(await records.putApp(body as never));
        if (op === 'replace-password') {
          return ctx.json(await records.replacePassword(body as never));
        }
      } catch (error) {
        const status = statusOf(error);
        if (status === 409) throw new APIError('CONFLICT', { message: 'It is there already.' });
        if (status === 403) throw new APIError('FORBIDDEN', { code: 'SIGN_IN_AGAIN' });
        if (status === 400) throw new APIError('BAD_REQUEST', { message: 'Not a record.' });
        throw new APIError('SERVICE_UNAVAILABLE', { code: 'CORE_UNAVAILABLE' });
      }
      throw new APIError('BAD_REQUEST', { message: 'That is not a change.' });
    },
  );

  return {
    id: 'sovereign-direct-sign-in',
    init(ctx) {
      if (ctx.options.emailAndPassword?.enabled) {
        throw new Error(
          'directSignIn cannot be used with accounts of the app’s own: give createAuthPreset localAccounts: false.',
        );
      }
    },
    // By the browser's network address, which core cannot see (core-app §3.6.7): it counts wrong passwords by account.
    rateLimit: [
      { pathMatcher: (path: string) => path === '/sv/direct/sign-in', window: 60, max: 10 },
      { pathMatcher: (path: string) => path === '/sv/direct/second-step', window: 60, max: 10 },
      { pathMatcher: (path: string) => path === '/sv/direct/sign-up', window: 60, max: 10 },
      {
        pathMatcher: (path: string) => path.startsWith('/sv/direct/passkey'),
        window: 60,
        max: 20,
      },
      { pathMatcher: (path: string) => path === '/sv/direct/password', window: 60, max: 10 },
      // An email each.
      { pathMatcher: (path: string) => path === '/sv/direct/verification', window: 60, max: 5 },
      { pathMatcher: (path: string) => path === '/sv/direct/reset', window: 60, max: 5 },
      // Tries at a link's token.
      {
        pathMatcher: (path: string) => /^\/sv\/direct\/(reset|verification)\/./.test(path),
        window: 60,
        max: 20,
      },
    ],
    endpoints: { ...routes, ...forms, directVault: vault },
  } satisfies BetterAuthPlugin;
}

/** What asking core about a session came to (auth.md §8.3). */
export type CoreCheck =
  /** Open still; the person's name and claims are renewed. */
  | 'live'
  /** Over: the app's session has ended too. Send the person to sign in. */
  | 'ended'
  /** Core did not answer: the session goes on, and is asked about again in a minute. */
  | 'unanswered'
  /** Not opened from the app's own page: check it by the browser (`/sign-in/sovereign?prompt=none`), as sdk §9.7 says. */
  | 'not-direct';

/** better-auth's context, whose adapter changes accounts and sessions so every hook runs (auth.md §4, rule 13). */
type AuthContext = {
  $context: Promise<{
    internalAdapter: {
      deleteSession(token: string): Promise<unknown>;
      updateUser(id: string, data: { name: string }): Promise<unknown>;
    };
  }>;
};

/**
 * Asks core, from the app's server, whether a session opened from the app's own page is open still (auth.md §8.3). For when
 * `needsCoreCheck` says one is due. While core cannot be reached the session goes on, until six days have passed since its last answer.
 */
export async function checkWithCore(
  {
    database,
    sovereign,
    auth,
  }: { database: Database; sovereign: Pick<DirectSteps, 'auth'>; auth: AuthContext },
  sessionId: string,
  now: number = Date.now(),
): Promise<CoreCheck> {
  const signIn = await readSignIn(database, sessionId);
  if (!signIn?.direct || !signIn.sid) return 'not-direct';
  const { rows } = await database.run('select token, user_id from sessions where id = ?', [
    sessionId,
  ]);
  const session = rows[0];
  if (!session) return 'ended';
  const adapter = (await auth.$context).internalAdapter;
  const end = async (): Promise<CoreCheck> => {
    await adapter.deleteSession(String(session.token));
    return 'ended';
  };
  // Said before asking: other pages opened meanwhile do not ask too.
  await database.run('update sv_core_sign_ins set asked_at = ? where session_id = ?', [
    now,
    sessionId,
  ]);
  let answer;
  try {
    answer = await sovereign.auth.checkSession(signIn.sid);
  } catch (error) {
    // The operator took this way in from the app: its sessions go with it.
    if (statusOf(error) === 403 && notAllowed(error)) return end();
    return now - signIn.checkedAt >= WITHOUT_AN_ANSWER_MS ? end() : 'unanswered';
  }
  if (!answer) return end();
  await database.run(
    'update sv_core_sign_ins set checked_at = ?, claims = ? where session_id = ?',
    [now, JSON.stringify(answer.claims), sessionId],
  );
  const name = text(answer.claims.name);
  if (name) {
    const kept = await database.run('select name from users where id = ?', [session.user_id]);
    if (kept.rows[0]?.name !== name) await adapter.updateUser(String(session.user_id), { name });
  }
  return 'live';
}

/**
 * Ends core's side of a session opened from the app's own page, before the app signs the person out of its own (auth.md §8.3).
 * `unreachable` says core's session may be open still: the app's ends all the same, and its page says so.
 */
export async function endWithCore(
  database: Database,
  sovereign: Pick<DirectSteps, 'auth'>,
  sessionId: string,
): Promise<'ended' | 'unreachable' | 'not-direct'> {
  const signIn = await readSignIn(database, sessionId);
  if (!signIn?.direct || !signIn.sid) return 'not-direct';
  try {
    await sovereign.auth.endSession(signIn.sid);
    return 'ended';
  } catch {
    return 'unreachable';
  }
}
