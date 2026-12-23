import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Database } from '@sovereignfs/database';
import { isSignInValue } from '@sovereignfs/crypto';
import { endSession } from '@sovereignfs/auth/server';
import { APIError } from 'better-auth/api';
import { ActivityService } from '../activity/service';
import { ApiError, invalidRequest } from '../api/errors';
import { countCall } from '../api/rate-limit';
import type { Auth } from '../auth/auth';
import { getDirectSession } from '../auth/session';
import { clientView, type ClientRow, type ClientView } from '../clients/registry';
import { claimsFor, rolesClaim } from '../oauth/claims';
import { isOfferedScope } from '../oauth/scopes';
import { CONTINUE_ON_CORE, duringDirectSignIn } from './operators';

/** Calls in a minute from one app (core-app §3.6.7). */
export const DIRECT_LIMIT = { count: 600, windowMs: 60_000 };
/** How long a second step waits, as long as better-auth keeps its own challenge. */
export const CONTINUATION_MS = 10 * 60_000;

const METHODS = ['totp', 'backup-code'] as const;
export type SecondStepMethod = (typeof METHODS)[number];

export type DirectAnswer =
  | { outcome: 'signed-in'; code: string }
  | { outcome: 'second-step'; continuation: string; methods: SecondStepMethod[] }
  | { outcome: 'continue-on-core' };

/** What the app's page asks the browser for a passkey with. */
export type PasskeyAsked = { continuation: string; challenge: string; rpId: string };

/** Marks a row of `direct_sign_ins` that waits for a passkey: the challenge follows. better-auth's own value never has a colon. */
const PASSKEY = 'passkey:';

/** What the app asked with its first call, without the address and the sign-in value. */
export type Asked = {
  redirectUri: string;
  scope: string;
  nonce: string;
  codeChallenge: string;
  replaces?: string;
  device?: { userAgent?: string; ipAddress?: string };
};

export type Reply = { status: number; code: string | undefined; headers: Headers; body: unknown };

const digest = (value: string) => createHash('sha256').update(value).digest('base64url');

export const denied = () => new ApiError(401, 'access_denied', 'That is not right.');
const expired = () =>
  new ApiError(401, 'continuation_expired', 'This sign-in took too long. Start again.');
const badClient = () =>
  new ApiError(401, 'invalid_client', 'The app’s ID or secret is wrong.', {
    'www-authenticate': 'Basic realm="Sovereign core"',
  });

/**
 * Signing a person in from an app's own page (core-app §3.6.7), for the app's server. It decides who may ask and what to answer, and
 * nothing about whether a person may sign in: better-auth's own sign-in, second step and session hooks and the provider's own
 * authorization do that, called as core's pages have them called. The session stays here; the app gets an authorization code.
 */
export class DirectSignIn {
  readonly #auth: Auth;
  readonly #database: Database;
  readonly #baseUrl: string;
  readonly #rpId: string;
  readonly #operatorsAllowed: () => Promise<boolean>;
  readonly #now: () => number;

  constructor(
    auth: Auth,
    database: Database,
    options: {
      baseUrl: string;
      /** The relying party of core's passkeys. */
      rpId: string;
      operatorsAllowed: () => Promise<boolean>;
      now?: () => number;
    },
  ) {
    this.#auth = auth;
    this.#database = database;
    this.#baseUrl = options.baseUrl;
    this.#rpId = options.rpId;
    this.#operatorsAllowed = options.operatorsAllowed;
    this.#now = options.now ?? Date.now;
  }

  // ---- the app ------------------------------------------------------------------

  /**
   * The app a call is from, by its ID and secret (HTTP Basic, each part percent-encoded, as at the token endpoint). An unknown app, a
   * wrong secret, a switched-off app and a public one answer alike. Then the call is counted, and refused unless an operator allowed the
   * app this; `ending` lets one that no longer may still sign its people out.
   */
  async app(request: Request, options: { ending?: boolean } = {}): Promise<ClientView> {
    const given = basicCredentials(request.headers.get('authorization'));
    if (!given) throw badClient();
    const context = await this.#auth.$context;
    const row = await context.adapter.findOne<ClientRow & { clientSecret?: string | null }>({
      model: 'oauthClient',
      where: [{ field: 'clientId', value: given.id }],
    });
    const right = sameText(digest(given.secret), row?.clientSecret ?? '');
    if (!row || !right || row.disabled === true) throw badClient();
    const app = clientView(row);
    if (app.type === 'public') throw badClient();

    const counted = await countCall(
      this.#database,
      `sign-in-app|${app.clientId}`,
      DIRECT_LIMIT.count,
      DIRECT_LIMIT.windowMs,
    );
    if (!counted.allowed) throw limited(counted.retryAfter);
    if (!options.ending && !(app.directSignIn && app.trusted)) {
      throw new ApiError(
        403,
        'direct_sign_in_off',
        'This app may not sign people in from its own page.',
      );
    }
    return app;
  }

  // ---- signing in ---------------------------------------------------------------

  async start(app: ClientView, body: Record<string, unknown>): Promise<DirectAnswer> {
    const email = text(body, 'email', 3, 320);
    const signInValue = text(body, 'signInValue', 1, 255);
    if (!isSignInValue(signInValue)) throw invalidRequest('signInValue is not a sign-in value.');
    const asked = this.asked(app, body);

    const reply = await this.asPerson(() =>
      this.#auth.api.signInEmail({
        body: { email, password: signInValue },
        headers: new Headers({ 'user-agent': asked.device?.userAgent ?? '' }),
        asResponse: true,
      }),
    );
    if (reply.code === CONTINUE_ON_CORE) return { outcome: 'continue-on-core' };
    // An address that is no address answers as a wrong one: the app's page checks it.
    if (reply.code === 'INVALID_EMAIL') throw denied();
    refuse(reply);

    if ((reply.body as { twoFactorRedirect?: unknown } | null)?.twoFactorRedirect === true) {
      const challenge = await this.#cookieIn(reply, await this.#name('two_factor'));
      const continuation = await this.#wait(app, asked, challenge);
      return { outcome: 'second-step', continuation, methods: [...METHODS] };
    }
    return this.open(app, asked, reply);
  }

  async secondStep(app: ClientView, body: Record<string, unknown>): Promise<DirectAnswer> {
    const continuation = text(body, 'continuation', 1, 255);
    const method = METHODS.find((name) => name === body.method);
    if (!method) throw invalidRequest('method must be totp or backup-code.');
    const code = text(body, 'code', 6, 64);

    const id = digest(continuation);
    const { rows } = await this.#database.run(
      'select two_factor, request from direct_sign_ins where id = ? and client_id = ? and expires_at > ?',
      [id, app.clientId, this.#now()],
    );
    const row = rows[0];
    // One that waits for a passkey is no second step.
    if (!row || String(row.two_factor).startsWith(PASSKEY)) throw expired();
    const asked = JSON.parse(String(row.request)) as Asked;
    // The app's addresses may have changed since; the provider would refuse the code after the session was opened.
    this.#mayReturnTo(app, asked.redirectUri);

    const headers = await this.signed('two_factor', String(row.two_factor));
    headers.set('user-agent', asked.device?.userAgent ?? '');
    const reply = await this.asPerson(() =>
      method === 'totp'
        ? this.#auth.api.verifyTOTP({ body: { code }, headers, asResponse: true })
        : this.#auth.api.verifyBackupCode({ body: { code }, headers, asResponse: true }),
    );
    // Any answer but a wrong code, or a wait, is the end of this continuation.
    if (reply.code !== undefined && AGAIN.has(reply.code)) refuse(reply);
    await this.#database.run('delete from direct_sign_ins where id = ?', [id]);
    if (reply.code === CONTINUE_ON_CORE) return { outcome: 'continue-on-core' };
    refuse(reply);
    return this.open(app, asked, reply);
  }

  /** Keeps what waits for the next call, for ten minutes, under a name only the app is given. */
  async #wait(app: ClientView, asked: Asked, value: string): Promise<string> {
    const continuation = randomBytes(32).toString('base64url');
    await this.#database.run('delete from direct_sign_ins where expires_at <= ?', [this.#now()]);
    await this.#database.run(
      'insert into direct_sign_ins (id, client_id, two_factor, request, expires_at) values (?, ?, ?, ?, ?)',
      [
        digest(continuation),
        app.clientId,
        value,
        JSON.stringify(asked),
        this.#now() + CONTINUATION_MS,
      ],
    );
    return continuation;
  }

  /** Begins a sign-in with a passkey: a challenge for the app's page. It says nothing about anyone, since nobody is named yet. */
  async startPasskey(app: ClientView, body: Record<string, unknown>): Promise<PasskeyAsked> {
    const asked = this.asked(app, body);
    const challenge = randomBytes(32).toString('base64url');
    const continuation = await this.#wait(app, asked, `${PASSKEY}${challenge}`);
    return { continuation, challenge, rpId: this.#rpId };
  }

  /**
   * The passkey's answer. It must come from the origin of the address the app asked to return to, and from no other, core's own included.
   * The challenge is taken whatever the outcome, so an answer counts once.
   */
  async answerPasskey(app: ClientView, body: Record<string, unknown>): Promise<DirectAnswer> {
    const continuation = text(body, 'continuation', 1, 255);
    const { response } = body;
    if (!response || typeof response !== 'object' || Array.isArray(response)) {
      throw invalidRequest('response must be the browser’s answer.');
    }
    const { rows } = await this.#database.run(
      `delete from direct_sign_ins where id = ? and client_id = ? and two_factor like ?
        returning two_factor, request, expires_at`,
      [digest(continuation), app.clientId, `${PASSKEY}%`],
    );
    const row = rows[0];
    if (!row || Number(row.expires_at) <= this.#now()) throw expired();
    const asked = JSON.parse(String(row.request)) as Asked;
    this.#mayReturnTo(app, asked.redirectUri);

    const reply = await this.asPerson(() =>
      this.#auth.api.openWithDirectPasskey({
        body: {
          challenge: String(row.two_factor).slice(PASSKEY.length),
          origin: new URL(asked.redirectUri).origin,
          response,
        },
        headers: new Headers({ 'user-agent': asked.device?.userAgent ?? '' }),
        asResponse: true,
      }),
    );
    if (reply.code === CONTINUE_ON_CORE) return { outcome: 'continue-on-core' };
    refuse(reply);
    return this.open(app, asked, reply);
  }

  /** A session is open: mark it as the app's, get its code, and end the one it replaces. Without a code, it is ended again. */
  async open(app: ClientView, asked: Asked, reply: Reply): Promise<DirectAnswer> {
    const token = await this.#cookieIn(reply, await this.#name('session'));
    const headers = await this.signed('session', token);
    const { rows } = await this.#database.run('select id, user_id from sessions where token = ?', [
      token,
    ]);
    const session = rows[0];
    if (!session) throw new Error('better-auth answered a sign-in without a session');
    const sessionId = String(session.id);
    const userId = String(session.user_id);
    const end = () => endSession(this.#auth, this.#database, userId, sessionId, headers);

    try {
      await this.#database.transaction(async (tx) => {
        await tx.run(
          'insert into direct_sessions (session_id, client_id, scopes, opened_at) values (?, ?, ?, ?)',
          [
            sessionId,
            app.clientId,
            asked.scope.split(' ').filter(isOfferedScope).join(' '),
            this.#now(),
          ],
        );
        // What the app says it saw, never the address of the app's own server.
        await tx.run('update sessions set ip_address = ? where id = ?', [
          asked.device?.ipAddress ?? '',
          sessionId,
        ]);
      });
      const answer = await this.#authorize(app, asked, headers);
      if (answer.outcome !== 'signed-in') {
        await end();
        return answer;
      }
      if (asked.replaces !== undefined && asked.replaces !== sessionId) {
        await this.#end(app, asked.replaces, userId);
      }
      await new ActivityService(this.#database, { now: this.#now }).recordSignIn(
        app.clientId,
        userId,
      );
      return answer;
    } catch (error) {
      await end().catch(() => undefined);
      throw error;
    }
  }

  /** The provider's own authorization, as the person: a code, a refusal of what the app asked, or something only core's pages can do. */
  async #authorize(app: ClientView, asked: Asked, headers: Headers): Promise<DirectAnswer> {
    const query = {
      client_id: app.clientId,
      response_type: 'code',
      redirect_uri: asked.redirectUri,
      scope: asked.scope,
      state: randomBytes(16).toString('base64url'),
      nonce: asked.nonce,
      code_challenge: asked.codeChallenge,
      code_challenge_method: 'S256',
    };
    const url = `${this.#baseUrl}/api/auth/oauth2/authorize?${new URLSearchParams(query)}`;
    const reply = await replyOf(
      (await this.#auth.api.oauth2Authorize({
        query,
        headers,
        request: new Request(url, { headers }),
        asResponse: true,
      } as unknown as Parameters<Auth['api']['oauth2Authorize']>[0])) as unknown as Response,
    );
    const location =
      reply.headers.get('location') ?? (reply.body as { url?: unknown } | null)?.url ?? undefined;
    if (typeof location !== 'string') {
      throw invalidRequest('The sign-in could not be authorized as it was asked for.');
    }
    const to = new URL(location, this.#baseUrl);
    const back = new URL(asked.redirectUri);
    if (to.origin !== back.origin || to.pathname !== back.pathname) {
      return { outcome: 'continue-on-core' };
    }
    const code = to.searchParams.get('code');
    if (code) return { outcome: 'signed-in', code };
    const error = to.searchParams.get('error') ?? 'invalid_request';
    throw invalidRequest(`The sign-in could not be authorized as it was asked for (${error}).`);
  }

  // ---- the session afterwards ---------------------------------------------------

  /** Whether a session this app opened is open still, and who the person is now. It counts as a use of the session. */
  async check(
    app: ClientView,
    sid: string,
  ): Promise<{ live: false } | { live: true; claims: Record<string, unknown> }> {
    const found = await this.session(app, sid);
    if (!found) return { live: false };
    const session = await getDirectSession(this.#auth, await this.signed('session', found.token));
    if (!session) return { live: false };
    // What it was given, less anything the app has since lost.
    const scopes = found.scopes.filter((scope) => app.scopes.includes(scope));
    const user = session.user as Record<string, unknown>;
    return {
      live: true,
      claims: {
        sub: session.user.id,
        ...claimsFor(user, scopes, this.#baseUrl),
        ...(scopes.includes('roles') && app.trusted ? rolesClaim(user) : {}),
      },
    };
  }

  /** Ends a session this app opened, with its tokens, as signing out does. False when there is none of the app's. */
  async end(app: ClientView, sid: string): Promise<boolean> {
    return this.#end(app, sid);
  }

  async #end(app: ClientView, sid: string, of?: string): Promise<boolean> {
    const found = await this.session(app, sid);
    if (!found || (of !== undefined && found.userId !== of)) return false;
    const headers = await this.signed('session', found.token);
    return endSession(this.#auth, this.#database, found.userId, sid, headers);
  }

  /** A session this app opened, by its `sid`. */
  async session(app: ClientView, sid: string) {
    const { rows } = await this.#database.run(
      `select s.token, s.user_id, d.scopes from direct_sessions d join sessions s on s.id = d.session_id
        where d.session_id = ? and d.client_id = ?`,
      [sid, app.clientId],
    );
    const row = rows[0];
    return row
      ? {
          token: String(row.token),
          userId: String(row.user_id),
          scopes: String(row.scopes).split(' '),
        }
      : undefined;
  }

  /** Ends a session better-auth opened for a call that is to give the app none. */
  async endOpened(reply: Reply): Promise<void> {
    const name = await this.#name('session');
    if (!reply.headers.getSetCookie().some((line) => line.startsWith(`${name}=`))) return;
    const token = await this.#cookieIn(reply, name);
    if (token === '') return;
    const { rows } = await this.#database.run('select id, user_id from sessions where token = ?', [
      token,
    ]);
    const row = rows[0];
    if (!row) return;
    const headers = await this.signed('session', token);
    await endSession(this.#auth, this.#database, String(row.user_id), String(row.id), headers);
  }

  // ---- what an app may ask ------------------------------------------------------

  asked(app: ClientView, body: Record<string, unknown>): Asked {
    const redirectUri = text(body, 'redirectUri', 1, 2048);
    this.#mayReturnTo(app, redirectUri);
    const scope = text(body, 'scope', 1, 1024);
    if (!scope.split(' ').includes('openid')) throw invalidRequest('scope must include openid.');
    const nonce = text(body, 'nonce', 16, 255);
    const codeChallenge = text(body, 'codeChallenge', 43, 43);
    if (!/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) {
      throw invalidRequest('codeChallenge must be an S256 challenge.');
    }
    const asked: Asked = { redirectUri, scope, nonce, codeChallenge };
    if (body.replaces !== undefined) asked.replaces = text(body, 'replaces', 1, 255);
    if (body.device !== undefined) asked.device = deviceOf(body.device);
    return asked;
  }

  #mayReturnTo(app: ClientView, redirectUri: string): void {
    if (!app.redirectUris.includes(redirectUri)) {
      throw invalidRequest('redirectUri is not one of the app’s addresses.');
    }
  }

  // ---- better-auth, asked as a person -------------------------------------------

  /** Runs one of better-auth's own calls, with the rule about operators in force for any session it makes. */
  async asPerson(run: () => Promise<Response>): Promise<Reply> {
    const operatorsAllowed = await this.#operatorsAllowed();
    try {
      return await replyOf(await duringDirectSignIn({ operatorsAllowed }, run));
    } catch (error) {
      // What a hook refuses before the call is thrown, not answered: the limit on wrong passwords is one.
      if (!(error instanceof APIError)) throw error;
      const headers = new Headers(error.headers as Record<string, string>);
      const code = (error.body as { code?: string } | undefined)?.code;
      return { status: error.statusCode, code, headers, body: error.body ?? null };
    }
  }

  async #name(cookie: 'session' | 'two_factor'): Promise<string> {
    const context = await this.#auth.$context;
    return cookie === 'session'
      ? context.authCookies.sessionToken.name
      : context.createAuthCookie('two_factor').name;
  }

  /** The value of a signed cookie an answer sets, without its signature: that is made again when it is needed, and never kept. */
  #cookieIn(reply: Reply, name: string): Promise<string> {
    for (const line of reply.headers.getSetCookie()) {
      const pair = line.slice(0, line.indexOf(';') === -1 ? undefined : line.indexOf(';'));
      const at = pair.indexOf('=');
      if (pair.slice(0, at) !== name) continue;
      const value = decodeURIComponent(pair.slice(at + 1));
      const dot = value.lastIndexOf('.');
      if (dot > 0) return Promise.resolve(value.slice(0, dot));
    }
    return Promise.reject(new Error('better-auth answered without the cookie it was to set'));
  }

  /** Request headers that carry one of better-auth's cookies, signed as better-auth signs it (HMAC-SHA256 with core's secret). */
  async signed(cookie: 'session' | 'two_factor', value: string): Promise<Headers> {
    const { secret } = await this.#auth.$context;
    const signature = createHmac('sha256', secret).update(value).digest('base64');
    return new Headers({
      cookie: `${await this.#name(cookie)}=${encodeURIComponent(`${value}.${signature}`)}`,
    });
  }
}

/** Refusals after which the same continuation may be answered again: a wrong code, and an account that has to wait. */
const AGAIN = new Set([
  'INVALID_CODE',
  'INVALID_BACKUP_CODE',
  'ACCOUNT_TEMPORARILY_LOCKED',
  'TOO_MANY_REQUESTS',
]);
const EXPIRED = new Set(['INVALID_TWO_FACTOR_COOKIE', 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE']);

/** Turns better-auth's refusal into the contract's, and returns when there was none. */
function refuse(reply: Reply): void {
  if (reply.status < 400) return;
  if (reply.status === 429) throw limited(Number(reply.headers.get('retry-after')) || 900);
  if (reply.code === 'EMAIL_NOT_VERIFIED') {
    throw new ApiError(403, 'email_not_verified', 'The email address is not verified yet.');
  }
  if (reply.code === 'ACCOUNT_DEACTIVATED') {
    throw new ApiError(403, 'account_deactivated', 'This account is deactivated.');
  }
  if (reply.code !== undefined && EXPIRED.has(reply.code)) throw expired();
  if (reply.status === 401 || (reply.code !== undefined && AGAIN.has(reply.code))) throw denied();
  throw new Error(`better-auth refused a direct sign-in: ${reply.status} ${reply.code ?? ''}`);
}

export const limited = (retryAfter: number) =>
  new ApiError(429, 'rate_limited', 'Too many tries. Wait, then try again.', {
    'retry-after': String(retryAfter),
  });

async function replyOf(response: Response): Promise<Reply> {
  const raw = await response.text();
  let body: unknown = null;
  try {
    body = raw === '' ? null : JSON.parse(raw);
  } catch {
    // Not JSON: a redirect has no body worth reading.
  }
  const code = (body as { code?: unknown } | null)?.code;
  return {
    status: response.status,
    code: response.status >= 400 && typeof code === 'string' ? code : undefined,
    headers: response.headers,
    body,
  };
}

function basicCredentials(header: string | null): { id: string; secret: string } | undefined {
  const encoded = /^basic ([A-Za-z0-9+/=]+)$/i.exec(header ?? '')?.[1];
  if (encoded === undefined || encoded.length > 2048) return undefined;
  const pair = Buffer.from(encoded, 'base64').toString('utf8');
  const at = pair.indexOf(':');
  if (at < 1) return undefined;
  try {
    return {
      id: decodeURIComponent(pair.slice(0, at)),
      secret: decodeURIComponent(pair.slice(at + 1)),
    };
  } catch {
    return undefined;
  }
}

function sameText(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A required field that is text of a certain length, with no control characters. */
export function text(
  body: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
): string {
  const value = body[field];
  if (
    typeof value !== 'string' ||
    value.length < min ||
    value.length > max ||
    // eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw invalidRequest(`${field} must be text of ${min} to ${max} characters.`);
  }
  return value;
}

function deviceOf(value: unknown): NonNullable<Asked['device']> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidRequest('device must be an object.');
  }
  const body = value as Record<string, unknown>;
  const extra = Object.keys(body).filter((key) => key !== 'userAgent' && key !== 'ipAddress');
  if (extra.length > 0) throw invalidRequest(`device has no ${extra.join(', ')}.`);
  return {
    // A header's value is Latin-1; a browser's own always is, and anything else would throw where it is set.
    ...(body.userAgent === undefined
      ? {}
      : { userAgent: text(body, 'userAgent', 0, 512).replace(/[^\x20-\x7e]/g, '?') }),
    ...(body.ipAddress === undefined ? {} : { ipAddress: text(body, 'ipAddress', 0, 45) }),
  };
}
