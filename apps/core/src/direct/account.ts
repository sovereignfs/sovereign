import { createHash } from 'node:crypto';
import type { Database } from '@sovereignfs/database';
import { isSignInValue } from '@sovereignfs/crypto';
import { ApiError, invalidRequest } from '../api/errors';
import { countCall } from '../api/rate-limit';
import type { Auth } from '../auth/auth';
import { CONFIRM_LIMIT, confirmPassword } from '../auth/confirm-password';
import type { PasswordPolicy } from '../auth/password-policy';
import { isFirstAccount } from '../auth/registration';
import { resetLinkAddress } from '../auth/reset-link';
import type { ClientView } from '../clients/registry';
import { addressHasKeys, KeyVault, VaultError } from '../keys/vault';
import { duringDirectMail } from './mail-links';
import { mayUseConsole } from './operators';
import { denied, limited, text, type DirectAnswer, type DirectSignIn, type Reply } from './sign-in';

/** Emails one address may be sent in an hour because apps' own pages asked, whatever apps they are. */
export const DIRECT_MAIL_LIMIT = { count: 5, windowMs: 60 * 60_000 };

export type DirectSignUpAnswer = DirectAnswer | { outcome: 'verify-email' };

const linkExpired = () =>
  new ApiError(401, 'link_expired', 'This link has expired or was already used.');

/**
 * The rest of an account's forms on an app's own page (core-app §3.6.7): making one, verifying its address, choosing a new password.
 * As signing in, each goes through better-auth's own call, so registration, invitations, the terms and the one-use links are held
 * where core's pages have them held. What an app may ask is decided by `DirectSignIn.app` before any of these is called.
 */
export class DirectAccount {
  readonly #auth: Auth;
  readonly #database: Database;
  readonly #signIn: DirectSignIn;
  readonly #options: {
    baseUrl: string;
    rpId: string;
    operatorsAllowed: () => Promise<boolean>;
    inviteOnly: () => Promise<boolean>;
    mailUnavailable: () => Promise<string | undefined>;
    passwordPolicy: PasswordPolicy;
    now?: () => number;
  };

  constructor(
    auth: Auth,
    database: Database,
    signIn: DirectSignIn,
    options: {
      baseUrl: string;
      /** The relying party of core's passkeys: whether a page can use them depends on it. */
      rpId: string;
      operatorsAllowed: () => Promise<boolean>;
      inviteOnly: () => Promise<boolean>;
      mailUnavailable: () => Promise<string | undefined>;
      passwordPolicy: PasswordPolicy;
      now?: () => number;
    },
  ) {
    this.#auth = auth;
    this.#database = database;
    this.#signIn = signIn;
    this.#options = options;
  }

  /** What the app's pages need to know to draw these forms. */
  async options() {
    const first = await isFirstAccount(this.#database);
    return {
      signUp: first ? 'on-core' : (await this.#options.inviteOnly()) ? 'invite-only' : 'open',
      email: (await this.#options.mailUnavailable()) === undefined,
      passwordPolicy: { ...this.#options.passwordPolicy },
      rpId: this.#options.rpId,
      termsUrl: `${this.#options.baseUrl}/tos`,
      privacyUrl: `${this.#options.baseUrl}/privacy`,
    };
  }

  // ---- making an account --------------------------------------------------------

  async signUp(app: ClientView, body: Record<string, unknown>): Promise<DirectSignUpAnswer> {
    const email = text(body, 'email', 3, 320);
    const signInValue = this.#value(body, 'signInValue');
    const name = text(body, 'name', 1, 255);
    if (body.agreedToTerms !== true) {
      throw invalidRequest('The Terms of Service and the Privacy Policy must be accepted.');
    }
    const asked = this.#signIn.asked(app, body);
    // The first account is the owner's, and is made on core's own page.
    if (await isFirstAccount(this.#database)) return { outcome: 'continue-on-core' };
    await this.#countMail(email);

    const optional = (field: string, max: number) =>
      body[field] === undefined ? {} : { [field]: text(body, field, 1, max) };
    const reply = await this.#mailing(app, () =>
      this.#signIn.asPerson(() =>
        this.#auth.api.signUpEmail({
          body: {
            name,
            email,
            password: signInValue,
            agreedToTerms: true,
            callbackURL: '/sign-in',
            ...optional('invite', 255),
            ...optional('timezone', 64),
            ...optional('locale', 35),
          } as NonNullable<Parameters<Auth['api']['signUpEmail']>[0]>['body'],
          headers: new Headers({ 'user-agent': asked.device?.userAgent ?? '' }),
          asResponse: true,
        }),
      ),
    );
    if (reply.code === 'INVITE_REQUIRED') {
      throw new ApiError(403, 'sign_up_closed', 'Sign-up needs an invitation for this address.');
    }
    if (reply.code?.startsWith('USER_ALREADY_EXISTS')) {
      // Only where addresses are not verified: with verification, better-auth answers a known address as an unknown one.
      throw new ApiError(409, 'conflict', 'That address cannot be used to sign up.');
    }
    refuse(reply);
    const made = reply.body as { token?: unknown; user?: { emailVerified?: unknown } };
    if (typeof made.token === 'string') return this.#signIn.open(app, asked, reply);
    // Verified by the invitation it came with: signed in with the value it has just been given, as core's own page does.
    if (made.user?.emailVerified === true) return this.#signIn.start(app, body);
    return { outcome: 'verify-email' };
  }

  // ---- emailed links ------------------------------------------------------------

  /** Sends the link that verifies an address again. The answer is the same whether or not there is an account to send it to. */
  async sendVerification(app: ClientView, body: Record<string, unknown>): Promise<{ sent: true }> {
    const email = text(body, 'email', 3, 320);
    await this.#countMail(email);
    refuse(
      await this.#mailing(app, () =>
        this.#signIn.asPerson(() =>
          this.#auth.api.sendVerificationEmail({
            body: { email, callbackURL: '/sign-in' },
            asResponse: true,
          }),
        ),
      ),
    );
    return { sent: true };
  }

  /**
   * Verifies an address with an emailed link's token. It opens no session for the app: the person signs in, with the password that opens
   * their keys too. The one better-auth opens for its own link's sake is ended at once.
   */
  async verify(body: Record<string, unknown>): Promise<{ verified: true }> {
    const token = text(body, 'token', 1, 4096);
    const reply = await this.#signIn.asPerson(() =>
      this.#auth.api.verifyEmail({ query: { token }, asResponse: true }),
    );
    await this.#signIn.endOpened(reply);
    // Said once the address is verified: an account that may open no session is verified all the same.
    if (reply.status >= 400 && !SAID_AFTER_VERIFYING.has(reply.code ?? '')) throw linkExpired();
    return { verified: true };
  }

  async sendReset(app: ClientView, body: Record<string, unknown>): Promise<{ sent: true }> {
    const email = text(body, 'email', 3, 320);
    await this.#countMail(email);
    refuse(
      await this.#mailing(app, () =>
        this.#signIn.asPerson(() =>
          this.#auth.api.requestPasswordReset({
            body: { email, redirectTo: '/reset-password' },
            asResponse: true,
          }),
        ),
      ),
    );
    return { sent: true };
  }

  /** Whose account a reset link is for, since the new sign-in value is made with the address, and whether they have keys it will lock. */
  async resetLink(body: Record<string, unknown>): Promise<{ email: string; hasKeys: boolean }> {
    const email = await this.#resetAddress(text(body, 'token', 1, 255));
    return { email, hasKeys: await addressHasKeys(this.#database, email) };
  }

  /** Sets the new password. Every session of the person ends, the apps' own among them, as on core's page. */
  async reset(body: Record<string, unknown>): Promise<{ changed: true }> {
    const token = text(body, 'token', 1, 255);
    const newPassword = this.#value(body, 'signInValue');
    await this.#resetAddress(token);
    const reply = await this.#signIn.asPerson(() =>
      this.#auth.api.resetPassword({ body: { token, newPassword }, asResponse: true }),
    );
    if (reply.code === 'INVALID_TOKEN') throw linkExpired();
    refuse(reply);
    return { changed: true };
  }

  /** The address a reset token is for. An operator's works only on core's page, where the link that carries it leads. */
  async #resetAddress(token: string): Promise<string> {
    const email = await resetLinkAddress(this.#auth, token, this.#now());
    if (email === undefined) throw linkExpired();
    const { rows } = await this.#database.run('select id from users where email = ?', [email]);
    if (await this.#keptOnCore(String(rows[0]?.id))) throw linkExpired();
    return email;
  }

  // ---- changing the password ----------------------------------------------------

  /**
   * Changes the password of the person of one of the app's sessions, who gives the one they have. Every session ends, and the app is given a
   * code for a new one. Someone with keys has the new password's way into them stored with it; an app that cannot make one sends them
   * to core's page, or every app's encrypted data would stay locked behind the old password.
   */
  async changePassword(app: ClientView, body: Record<string, unknown>): Promise<DirectAnswer> {
    const sid = text(body, 'sid', 1, 255);
    const currentPassword = this.#value(body, 'signInValue');
    const newPassword = this.#value(body, 'newSignInValue');
    const asked = this.#signIn.asked(app, body);
    const session = await this.#signIn.session(app, sid);
    if (!session) throw new ApiError(403, 'sign_in_again', 'That session is over.');
    const { userId } = session;
    if (await this.#keptOnCore(userId)) return { outcome: 'continue-on-core' };
    // better-auth's own limit is on its HTTP routes, which this is not: without the count, a session would be enough to guess with.
    const given = await confirmPassword(this.#database, this.#auth, userId, currentPassword);
    if (given === 'limited') throw limited(CONFIRM_LIMIT.windowMs / 1000);
    if (given === 'wrong') throw denied();

    const vault = new KeyVault(this.#database, this.#now);
    const { account, waysIn } = await vault.read(userId);
    const wayIn = body.wayIn === undefined ? undefined : wayInOf(body.wayIn);
    if (account && !(wayIn && app.scopes.includes('keys'))) return { outcome: 'continue-on-core' };
    const old = waysIn.filter((each) => each.way === 'password');
    if (account && wayIn) {
      if (old.some((each) => each.id === wayIn.id)) throw invalidRequest('wayIn.id is in use.');
      try {
        // Before the password changes: were it to fail after, the person would have no way in but the kit.
        await vault.putWayIn(userId, { way: 'password', ...wayIn });
      } catch (error) {
        throw error instanceof VaultError ? invalidRequest(error.message) : error;
      }
    }

    let reply: Reply;
    try {
      const headers = await this.#signIn.signed('session', session.token);
      headers.set('user-agent', asked.device?.userAgent ?? '');
      reply = await this.#signIn.asPerson(() =>
        this.#auth.api.changePassword({
          body: { currentPassword, newPassword, revokeOtherSessions: true },
          headers,
          asResponse: true,
        }),
      );
      if (reply.code === 'INVALID_PASSWORD') throw denied();
      refuse(reply);
    } catch (error) {
      if (account && wayIn) await vault.removeWayIn(userId, 'password', wayIn.id);
      throw error;
    }
    if (account) {
      for (const each of old) await vault.removeWayIn(userId, 'password', each.id);
    }
    return this.#signIn.open(app, asked, reply);
  }

  // ---- shared -------------------------------------------------------------------

  #now = () => (this.#options.now ?? Date.now)();

  async #keptOnCore(userId: string): Promise<boolean> {
    return (
      (await mayUseConsole(this.#database, userId)) && !(await this.#options.operatorsAllowed())
    );
  }

  #value(body: Record<string, unknown>, field: string): string {
    const value = text(body, field, 1, 255);
    if (!isSignInValue(value)) throw invalidRequest(`${field} is not a sign-in value.`);
    return value;
  }

  /** Counted for every address alike, before anything is looked up, so a refusal says nothing about who has an account. */
  async #countMail(email: string): Promise<void> {
    const address = createHash('sha256').update(email.trim().toLowerCase()).digest('base64url');
    const counted = await countCall(
      this.#database,
      `direct-mail|${address}`,
      DIRECT_MAIL_LIMIT.count,
      DIRECT_MAIL_LIMIT.windowMs,
    );
    if (!counted.allowed) throw limited(counted.retryAfter);
  }

  #mailing<T>(app: ClientView, run: () => Promise<T>): Promise<T> {
    return duringDirectMail(
      { returnUri: app.directReturnUri, operatorsAllowed: this.#options.operatorsAllowed },
      run,
    );
  }
}

/** Refusals of the session a verified address would get, which say nothing against the address. */
const SAID_AFTER_VERIFYING = new Set(['CONTINUE_ON_CORE', 'ACCOUNT_DEACTIVATED']);

function refuse(reply: Reply): void {
  if (reply.status < 400) return;
  if (reply.code === 'EMAIL_NOT_AVAILABLE') {
    throw new ApiError(503, 'email_unavailable', 'Email is not set up on this instance.');
  }
  if (reply.status === 429) throw limited(Number(reply.headers.get('retry-after')) || 600);
  if (reply.status === 400 || reply.status === 422) {
    const { message } = (reply.body ?? {}) as { message?: unknown };
    throw invalidRequest(typeof message === 'string' ? message : 'That cannot be used.');
  }
  throw new Error(
    `better-auth refused an account call from an app: ${reply.status} ${reply.code ?? ''}`,
  );
}

function wayInOf(value: unknown): { id: string; record: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidRequest('wayIn must be an object.');
  }
  const body = value as Record<string, unknown>;
  const extra = Object.keys(body).filter((key) => key !== 'id' && key !== 'record');
  if (extra.length > 0) throw invalidRequest(`wayIn has no ${extra.join(', ')}.`);
  return { id: text(body, 'id', 1, 255), record: text(body, 'record', 2, 8192) };
}
