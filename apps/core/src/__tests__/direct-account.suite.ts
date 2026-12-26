/**
 * An account's other forms on an app's own page (core-app §3.6.7): signing up, verifying, a reset and a change of password, against a real
 * database, better-auth, the provider and the real mail service on a transport that keeps what it is given. One suite, run by
 * `direct-account.test.ts` on a SQLite file and by `direct-account.db.test.ts` on whichever dialect the CI leg started.
 */
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FieldCipher } from '@sovereignfs/crypto';
import type { Database } from '@sovereignfs/database';
import type { TestDatabase } from '@sovereignfs/database/testing';
import { createMemoryTransport, type MemoryTransport } from '@sovereignfs/mailer';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { createAuth } from '../auth/auth';
import { authMailFrom } from '../auth/mail';
import { registrationFrom } from '../auth/registration';
import { ROLE_ADMIN } from '../auth/roles';
import { resolveAuthSettings } from '../auth/settings';
import { config } from '../config';
import { migrateCore } from '../db/migrate';
import { DIRECT_MAIL_LIMIT, DirectAccount } from '../direct/account';
import { DirectSignIn } from '../direct/sign-in';
import { KeyVault } from '../keys/vault';
import { EmailService } from '../mail/emails';
import { MailService } from '../mail/service';
import { SettingsStore } from '../settings/store';
import { BASE_URL, PASSWORD, SECRET, makeAuth, signInValueOf, signUp } from './auth-harness';
import { expectMatchesContract } from './core-api-contract';
import {
  REDIRECT,
  actorOf,
  exchangeCode,
  pkce,
  publishedKeys,
  registerClient,
  registryFor,
  useDatabase,
  verifyJwt,
} from './oauth-harness';

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const TABLES = [
  'key_wraps',
  'key_accounts',
  'direct_sessions',
  'direct_sign_ins',
  'activity',
  'logout_notices',
  'token_revocations',
  'managed_clients',
  'oauth_access_tokens',
  'oauth_refresh_tokens',
  'oauth_consents',
  'oauth_client_resources',
  'oauth_clients',
  'oauth_resources',
  'jwks',
  'rate_limits',
  'sessions',
  'accounts',
  'verifications',
  'invites',
  'users',
  'instance_settings',
];
const NEXT = signInValueOf('the next long passphrase');
const RETURN = `${new URL(REDIRECT).origin}/sign-in/link`;
const ADA = 'ada@sovereign.local';

export function directAccountSuite(createDatabase: () => Promise<TestDatabase>): void {
  let target: TestDatabase;
  let db: Database;
  let transport: MemoryTransport;
  const pending: Promise<unknown>[] = [];
  beforeAll(async () => {
    target = await createDatabase();
    db = await target.open();
    await migrateCore(db, MIGRATIONS);
    useDatabase(db);
  });
  afterAll(async () => {
    await db.close().catch(() => undefined);
    await target.cleanup();
  });
  beforeEach(async () => {
    transport = createMemoryTransport();
    for (const table of TABLES) await db.run(`delete from ${table}`);
  });
  afterEach(async () => {
    while (pending.length > 0) await Promise.allSettled(pending.splice(0));
    vi.restoreAllMocks();
  });

  const wrong = async (run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (error) {
      if (error instanceof ApiError) return [error.status, error.code];
      throw error;
    }
    throw new Error('it was not refused');
  };
  const count = async (table: string) =>
    Number((await db.run(`select count(*) as n from ${table}`)).rows[0]?.n);

  /** An instance with an owner, an app with its own page and an address for links, and the service. */
  async function setUp(
    options: {
      inviteOnly?: boolean;
      verify?: boolean;
      noMail?: boolean;
      returnUri?: string;
      scopes?: string[];
    } = {},
  ) {
    // The owner and the app are made without verification, so nothing of them is in the mailbox.
    const plain = makeAuth(db);
    const owner = await signUp(plain, { email: 'owner@sovereign.local' });
    const client = await registerClient(plain, owner.jar, { name: 'Ledger' });
    await registryFor(plain).update(await actorOf(plain, owner.jar), client.clientId, {
      directSignIn: true,
      directReturnUri: options.returnUri ?? RETURN,
      ...(options.scopes?.includes('keys') ? { keyReturnUri: `${RETURN}/key` } : {}),
    });
    const cfg = config.load({
      SV_URL: BASE_URL,
      SV_AUTH_SECRET: SECRET,
      SV_AUTH_REQUIRE_EMAIL_VERIFICATION: String(options.verify ?? true),
      SV_AUTH_INVITE_ONLY: String(options.inviteOnly ?? false),
      ...(options.noMail
        ? {}
        : {
            SV_SMTP_HOST: 'smtp.sovereign.local',
            SV_SMTP_FROM: 'Sovereign <no-reply@core.sovereign.local>',
          }),
    });
    const store = new SettingsStore({
      database: db,
      cipher: FieldCipher.fromKeyRing(`k1:${randomBytes(32).toString('base64')}`),
      config: cfg,
      cacheMs: 0,
    });
    const via = transport;
    const mail = new MailService(store, { createTransport: () => via });
    const settings = resolveAuthSettings(cfg);
    const auth = createAuth(db, settings, {
      registration: registrationFrom(store),
      mail: authMailFrom(new EmailService({ mail, settings: store, config: cfg }), mail),
      background: (task) => void pending.push(task),
    });
    const state = { operatorsAllowed: false };
    const shared = {
      baseUrl: BASE_URL,
      rpId: new URL(BASE_URL).hostname,
      operatorsAllowed: () => Promise.resolve(state.operatorsAllowed),
    };
    const direct = new DirectSignIn(auth, db, shared);
    const account = new DirectAccount(auth, db, direct, {
      ...shared,
      inviteOnly: () => registrationFrom(store).inviteOnly(),
      mailUnavailable: () => Promise.resolve(options.noMail ? 'not set up' : undefined),
      passwordPolicy: settings.passwordPolicy,
    });
    const app = await direct.app(
      new Request(BASE_URL, {
        headers: {
          authorization: `Basic ${Buffer.from(
            `${encodeURIComponent(client.clientId)}:${encodeURIComponent(client.secret ?? '')}`,
          ).toString('base64')}`,
        },
      }),
    );
    const keys = pkce();
    const code = {
      redirectUri: REDIRECT,
      scope: 'openid profile email',
      nonce: 'a-nonce-that-is-long',
      codeChallenge: keys.challenge,
    };
    const signUpBody = (over: Record<string, unknown> = {}) => ({
      name: 'Ada',
      email: ADA,
      signInValue: PASSWORD,
      agreedToTerms: true,
      ...code,
      ...over,
    });
    const settled = async () => {
      while (pending.length > 0) await Promise.all(pending.splice(0));
    };
    /** The only link in the last email to an address. */
    const link = async (to = ADA) => {
      await settled();
      const text = via.sent.filter((message) => message.to.includes(to)).at(-1)?.text ?? '';
      return new URL(/https?:\/\/[^\s)\]>"']+/.exec(text)?.[0] ?? 'missing:');
    };
    const tokenIn = (url: URL, kind: string) =>
      new URLSearchParams(url.hash.slice(1)).get(kind) ?? '';
    const signIn = (signInValue: string, email = ADA) =>
      direct.start(app, { email, signInValue, ...code });
    /** The `sid` of the session a code opens. */
    const sidOf = async (answer: Awaited<ReturnType<typeof signIn>> | { outcome: string }) => {
      if (!('code' in answer)) throw new Error(answer.outcome);
      const tokens = await exchangeCode(auth, client, answer.code, keys.verifier);
      return String(verifyJwt(String(tokens.body.id_token), await publishedKeys(auth)).payload.sid);
    };
    const mails = async (to: string) => {
      await settled();
      return via.sent.filter((message) => message.to.includes(to)).length;
    };
    return {
      ...{ account, app, auth, code, direct, link, mails, sidOf, signIn, signUpBody, state },
      tokenIn,
    };
  }

  /** A verified person who signed up on the app's page. */
  async function withAda(options: Parameters<typeof setUp>[0] = {}) {
    const world = await setUp(options);
    await world.account.signUp(world.app, world.signUpBody());
    await world.account.verify({ token: world.tokenIn(await world.link(), 'verify') });
    const id = String((await db.run('select id from users where email = ?', [ADA])).rows[0]?.id);
    return { ...world, id };
  }

  describe('what the page is told', () => {
    it('says who may sign up, and whether email works', async () => {
      const { account } = await setUp({ inviteOnly: true, noMail: true });
      const options = await account.options();
      expectMatchesContract('getDirectSignInOptions', 200, options);
      expect(options).toMatchObject({ signUp: 'invite-only', email: false });
      await db.run('delete from users');
      expect((await account.options()).signUp).toBe('on-core');
    });
  });

  describe('signing up', () => {
    it('sends a link to the app’s registered page, which verifies the address and opens no session', async () => {
      const { account, app, signUpBody, link, tokenIn, signIn, sidOf } = await setUp();
      const before = await count('sessions');
      const answer = await account.signUp(app, signUpBody());
      expectMatchesContract('signUpDirectly', 200, answer);
      expect(answer).toEqual({ outcome: 'verify-email' });
      expect(await wrong(() => signIn(PASSWORD))).toEqual([403, 'email_not_verified']);
      const url = await link();
      expect(url.origin + url.pathname + url.search).toBe(RETURN);
      const token = tokenIn(url, 'verify');
      expectMatchesContract('confirmDirectVerification', 200, await account.verify({ token }));
      expect(await count('sessions')).toBe(before);
      expect(await sidOf(await signIn(PASSWORD))).toBeTruthy();
    });

    it('answers an address that has an account as a new one, and sends it nothing', async () => {
      const { account, app, signUpBody, mails } = await setUp();
      const answer = await account.signUp(app, signUpBody({ email: 'owner@sovereign.local' }));
      expect(answer).toEqual({ outcome: 'verify-email' });
      expect(await mails('owner@sovereign.local')).toBe(0);
      expect(await count('users')).toBe(1);
    });

    it('signs in at once where addresses are not verified', async () => {
      const { account, app, signUpBody, sidOf } = await setUp({ verify: false });
      expect(await sidOf(await account.signUp(app, signUpBody()))).toBeTruthy();
      expect(await wrong(() => account.signUp(app, signUpBody()))).toEqual([409, 'conflict']);
    });

    it('needs an invitation where core does, and an emailed one verifies the address', async () => {
      const { account, app, signUpBody, sidOf, mails } = await setUp({ inviteOnly: true });
      const closed = [403, 'sign_up_closed'];
      expect(await wrong(() => account.signUp(app, signUpBody()))).toEqual(closed);
      await db.run('insert into invites (id, email, created_at, emailed_at) values (?, ?, ?, ?)', [
        'an-invite',
        ADA,
        Date.now(),
        Date.now(),
      ]);
      const other = signUpBody({ email: 'eve@sovereign.local', invite: 'an-invite' });
      expect(await wrong(() => account.signUp(app, other))).toEqual(closed);
      const answer = await account.signUp(app, signUpBody({ invite: 'an-invite' }));
      expect(await sidOf(answer)).toBeTruthy();
      // The account-created notice, and no link to follow.
      expect(await mails(ADA)).toBe(1);
    });

    it('needs the terms, a derived value and one of the app’s addresses, and makes nobody without them', async () => {
      const { account, app, signUpBody } = await setUp();
      for (const over of [
        { agreedToTerms: false },
        { agreedToTerms: 'true' },
        { signInValue: 'a plain password' },
        { redirectUri: 'https://evil.example/cb' },
      ]) {
        expect(await wrong(() => account.signUp(app, signUpBody(over)))).toEqual([
          400,
          'invalid_request',
        ]);
      }
      expect(await count('users')).toBe(1);
    });

    it('takes no role from the app, and never makes the first account', async () => {
      const { account, app, signUpBody } = await setUp();
      await account.signUp(app, signUpBody({ role: 'platform:owner' }));
      const { rows } = await db.run('select role from users where email = ?', [ADA]);
      expect(rows[0]?.role).toBe('platform:user');
      await db.run('delete from accounts');
      await db.run('delete from users');
      expect(await account.signUp(app, signUpBody())).toEqual({ outcome: 'continue-on-core' });
      expect(await count('users')).toBe(0);
    });

    it('is refused for every address while email is needed and not set up', async () => {
      const { account, app, signUpBody } = await setUp({ noMail: true });
      const no = [503, 'email_unavailable'];
      expect(await wrong(() => account.signUp(app, signUpBody()))).toEqual(no);
      expect(await wrong(() => account.sendReset(app, { email: ADA }))).toEqual(no);
      const known = { email: 'owner@sovereign.local' };
      expect(await wrong(() => account.sendReset(app, known))).toEqual(no);
    });
  });

  describe('emailed links', () => {
    it('are asked for alike for an address with an account and one without', async () => {
      const { account, app, mails } = await withAda();
      const before = await mails(ADA);
      const known = await account.sendReset(app, { email: ADA });
      expectMatchesContract('sendDirectReset', 200, known);
      expect(await account.sendReset(app, { email: 'nobody@sovereign.local' })).toEqual(known);
      expect(await account.sendVerification(app, { email: 'nobody@sovereign.local' })).toEqual(
        known,
      );
      expect(await mails(ADA)).toBe(before + 1);
      expect(await mails('nobody@sovereign.local')).toBe(0);
    });

    it('are counted by address, with an account or without', async () => {
      const { account, app } = await setUp();
      for (const email of ['nobody@sovereign.local', 'owner@sovereign.local']) {
        for (let i = 0; i < DIRECT_MAIL_LIMIT.count; i += 1)
          await account.sendReset(app, { email });
        const again = { email: email.toUpperCase() };
        expect(await wrong(() => account.sendReset(app, again))).toEqual([429, 'rate_limited']);
      }
    });

    it('lead to core’s own page when the app has none registered', async () => {
      const { account, app, signUpBody, link } = await setUp({ returnUri: '' });
      await account.signUp(app, signUpBody());
      expect((await link()).origin).toBe(BASE_URL);
    });

    it('keep an operator’s on core’s page, and take no operator’s token from an app', async () => {
      const { account, app, link, state, id } = await withAda();
      await db.run('update users set role = ? where id = ?', [ROLE_ADMIN, id]);
      await account.sendReset(app, { email: ADA });
      const url = await link();
      expect(url.origin).toBe(BASE_URL);
      const token = url.pathname.split('/').at(-1) ?? '';
      const expired = [401, 'link_expired'];
      expect(await wrong(() => account.resetLink({ token }))).toEqual(expired);
      expect(await wrong(() => account.reset({ token, signInValue: NEXT }))).toEqual(expired);
      state.operatorsAllowed = true;
      expect((await account.resetLink({ token })).email).toBe(ADA);
    });

    it('refuse a token that is not one', async () => {
      const { account } = await setUp();
      const expired = [401, 'link_expired'];
      expect(await wrong(() => account.verify({ token: 'made-up' }))).toEqual(expired);
      expect(await wrong(() => account.resetLink({ token: 'made-up' }))).toEqual(expired);
    });
  });

  describe('a reset', () => {
    it('says whose it is, sets the password once, and ends every session', async () => {
      const { account, app, link, tokenIn, signIn, sidOf, direct } = await withAda();
      const sid = await sidOf(await signIn(PASSWORD));
      await account.sendReset(app, { email: ADA });
      const url = await link();
      expect(url.origin + url.pathname + url.search).toBe(RETURN);
      const token = tokenIn(url, 'reset');
      const whose = await account.resetLink({ token });
      expectMatchesContract('readDirectResetLink', 200, whose);
      expect(whose).toEqual({ email: ADA, hasKeys: false });
      const done = await account.reset({ token, signInValue: NEXT });
      expectMatchesContract('confirmDirectReset', 200, done);
      expect((await direct.check(app, sid)).live).toBe(false);
      expect(await wrong(() => signIn(PASSWORD))).toEqual([401, 'access_denied']);
      expect((await signIn(NEXT)).outcome).toBe('signed-in');
      const again = { token, signInValue: PASSWORD };
      expect(await wrong(() => account.reset(again))).toEqual([401, 'link_expired']);
    });
  });

  describe('changing the password', () => {
    const KEY = (n: number) => Buffer.alloc(32, n).toString('base64url');
    const record = (tag: string) => JSON.stringify({ suite: 1, nonce: 'n', ciphertext: tag });
    const giveKeys = (id: string) =>
      new KeyVault(db).setUp(
        id,
        {
          suite: 1,
          unlockSalt: KEY(1),
          signingPublic: KEY(2),
          signingPrivate: record('signing'),
        },
        [{ way: 'password', id: 'old', record: record('old') }],
      );
    const ways = async (id: string) =>
      (await new KeyVault(db).read(id)).waysIn.map((wayIn) => wayIn.id);

    it('takes the one they have, ends every session and gives a code for a new one', async () => {
      const { account, app, code, signIn, sidOf, direct } = await withAda();
      const sid = await sidOf(await signIn(PASSWORD));
      const change = { sid, signInValue: PASSWORD, newSignInValue: NEXT, ...code };
      const answer = await account.changePassword(app, change);
      expectMatchesContract('changeDirectPassword', 200, answer);
      const next = await sidOf(answer);
      expect(next).not.toBe(sid);
      expect((await direct.check(app, sid)).live).toBe(false);
      expect((await direct.check(app, next)).live).toBe(true);
      expect((await signIn(NEXT)).outcome).toBe('signed-in');
      expect(await wrong(() => account.changePassword(app, change))).toEqual([
        403,
        'sign_in_again',
      ]);
    });

    it('counts wrong ones, and then refuses the right one too', async () => {
      const { account, app, code, signIn, sidOf } = await withAda();
      const sid = await sidOf(await signIn(PASSWORD));
      const change = (signInValue: string) =>
        account.changePassword(app, { sid, signInValue, newSignInValue: NEXT, ...code });
      for (let i = 0; i < 5; i += 1) {
        expect(await wrong(() => change(signInValueOf(`w${i}`)))).toEqual([401, 'access_denied']);
      }
      expect(await wrong(() => change(PASSWORD))).toEqual([429, 'rate_limited']);
    });

    it('moves the way into the keys with it, and changes nothing without one', async () => {
      const { account, app, code, signIn, sidOf, id } = await withAda({ scopes: ['keys'] });
      await giveKeys(id);
      const sid = await sidOf(await signIn(PASSWORD));
      const change = (over: Record<string, unknown>) =>
        account.changePassword(app, {
          sid,
          signInValue: PASSWORD,
          newSignInValue: NEXT,
          ...code,
          ...over,
        });
      expect(await change({})).toEqual({ outcome: 'continue-on-core' });
      const wayIn = { id: 'new', record: record('new') };
      const no = [401, 'access_denied'];
      expect(await wrong(() => change({ signInValue: NEXT, wayIn }))).toEqual(no);
      expect(await ways(id)).toEqual(['old']);
      expect((await signIn(PASSWORD)).outcome).toBe('signed-in');
      expect((await change({ wayIn })).outcome).toBe('signed-in');
      expect(await ways(id)).toEqual(['new']);
    });

    it('sends someone with keys to core when the app may not hold any', async () => {
      const { account, app, code, signIn, sidOf, id } = await withAda();
      await giveKeys(id);
      const sid = await sidOf(await signIn(PASSWORD));
      const wayIn = { id: 'new', record: record('new') };
      const change = { sid, signInValue: PASSWORD, newSignInValue: NEXT, wayIn, ...code };
      expect(await account.changePassword(app, change)).toEqual({ outcome: 'continue-on-core' });
      expect(await ways(id)).toEqual(['old']);
    });
  });
}
