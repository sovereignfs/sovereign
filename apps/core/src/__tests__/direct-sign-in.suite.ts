/**
 * Direct sign-in (core-app §3.6.7) against a real database, better-auth and the real provider: who may ask, what a sign-in comes to, the
 * second step, operators, and the session afterwards. One suite, run by `direct-sign-in.test.ts` on a SQLite file and by
 * `direct-sign-in.db.test.ts` on whichever dialect the CI leg started.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database } from '@sovereignfs/database';
import type { TestDatabase } from '@sovereignfs/database/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ActivityService } from '../activity/service';
import { ApiError } from '../api/errors';
import { ROLE_ADMIN } from '../auth/roles';
import type { ClientView } from '../clients/registry';
import { migrateCore } from '../db/migrate';
import { CONTINUATION_MS, DirectSignIn } from '../direct/sign-in';
import { DirectVault, VAULT_OPEN_MS } from '../direct/vault';
import { KeyVault } from '../keys/vault';
import { removeAccess } from '../oauth/revocation';
import { listSessions } from '../sessions/sessions';
import {
  BASE_URL,
  Jar,
  PASSWORD,
  call,
  makeAuthWithTasks,
  signInValueOf,
  signUp,
} from './auth-harness';
import { expectMatchesContract } from './core-api-contract';
import {
  REDIRECT,
  actorOf,
  authorize,
  exchangeCode,
  pkce,
  publishedKeys,
  refresh,
  registerClient,
  registryFor,
  useDatabase,
  verifyJwt,
  type RegisteredClient,
} from './oauth-harness';
import { passkeyOrigins } from '../direct/origins';
import { secretOf, totp } from './totp';
import { VirtualAuthenticator, type CreationOptions } from './webauthn';

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const RP_ID = new URL(BASE_URL).hostname;
const TABLES = [
  'passkeys',
  'key_apps',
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
  'two_factors',
  'accounts',
  'verifications',
  'users',
];

export function directSignInSuite(createDatabase: () => Promise<TestDatabase>): void {
  let target: TestDatabase;
  let db: Database;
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
    for (const table of TABLES) await db.run(`delete from ${table}`);
  });

  const basic = (client: RegisteredClient, secret = client.secret ?? '') =>
    new Request(`${BASE_URL}/api/v1/sign-in`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(
          `${encodeURIComponent(client.clientId)}:${encodeURIComponent(secret)}`,
        ).toString('base64')}`,
      },
    });

  const refused = async (run: () => Promise<unknown>): Promise<ApiError> => {
    try {
      await run();
    } catch (error) {
      if (error instanceof ApiError) return error;
      throw error;
    }
    throw new Error('it was not refused');
  };
  const wrong = async (run: () => Promise<unknown>) => {
    const error = await refused(run);
    return [error.status, error.code];
  };

  /** An owner, a person, an app allowed direct sign-in, and the service. */
  async function setUp(env: Record<string, string> = {}) {
    const { auth, settled } = makeAuthWithTasks(db);
    const owner = await signUp(auth, { email: 'owner@sovereign.local' });
    const person = await signUp(auth, { email: 'ada@sovereign.local', name: 'Ada' });
    const client = await registerClient(auth, owner.jar, { name: 'Ledger' });
    const registry = registryFor(auth);
    const actor = await actorOf(auth, owner.jar);
    await registry.update(actor, client.clientId, { directSignIn: true });
    const state = { operatorsAllowed: false, now: Date.now() };
    // The accounts are made without the environment asked for: signing up under it might open no session.
    const direct = new DirectSignIn(makeAuthWithTasks(db, env).auth, db, {
      baseUrl: BASE_URL,
      rpId: RP_ID,
      operatorsAllowed: () => Promise.resolve(state.operatorsAllowed),
      now: () => state.now,
    });
    const app: ClientView = await direct.app(basic(client));
    const keys = pkce();
    const asked = (over: Record<string, unknown> = {}) => ({
      email: person.email,
      signInValue: PASSWORD,
      redirectUri: REDIRECT,
      scope: 'openid profile email offline_access',
      nonce: 'a-nonce-that-is-long',
      codeChallenge: keys.challenge,
      ...over,
    });
    const sessions = async () =>
      Number((await db.run('select count(*) as n from sessions')).rows[0]?.n);
    /** A whole sign-in: the tokens, and the `sid`. */
    const signIn = async (over: Record<string, unknown> = {}) => {
      const answer = await direct.start(app, asked(over));
      expectMatchesContract('startDirectSignIn', 200, answer);
      if (answer.outcome !== 'signed-in') throw new Error(answer.outcome);
      const tokens = await exchangeCode(auth, client, answer.code, keys.verifier);
      expect(tokens.status).toBe(200);
      const id = verifyJwt(String(tokens.body.id_token), await publishedKeys(auth));
      return { tokens: tokens.body, claims: id.payload, sid: String(id.payload.sid) };
    };
    const idOf = async (email: string) =>
      String((await db.run('select id from users where email = ?', [email])).rows[0]?.id);
    return {
      auth,
      settled,
      owner,
      person,
      client,
      registry,
      actor,
      state,
      direct,
      app,
      asked,
      sessions,
      signIn,
      idOf,
      keys,
    };
  }

  /** Turns the authenticator app on for someone signed in, and gives its codes. */
  async function withSecondStep(auth: Awaited<ReturnType<typeof setUp>>['auth'], jar: Jar) {
    await db.run('update users set email_verified = ?', [db.family === 'postgres' ? true : 1]);
    const enabled = await call(auth, 'POST', '/two-factor/enable', {
      jar,
      body: { password: PASSWORD },
    });
    const secret = secretOf(String(enabled.body.totpURI));
    const code = () => Promise.resolve(totp(secret));
    const on = await call(auth, 'POST', '/two-factor/verify-totp', {
      jar,
      body: { code: await code() },
    });
    expect(on.status).toBe(200);
    return { code, backup: enabled.body.backupCodes as string[] };
  }

  /** A passkey of someone signed in, made on core's page; afterwards it is used on the app's. */
  async function withPasskey(auth: Awaited<ReturnType<typeof setUp>>['auth'], jar: Jar) {
    const device = new VirtualAuthenticator({ origin: BASE_URL });
    const options = await call(auth, 'GET', '/passkey/generate-register-options?name=Phone', {
      jar,
    });
    const made = await call(auth, 'POST', '/passkey/verify-registration', {
      jar,
      body: { response: device.register(options.body as CreationOptions), name: 'Phone' },
    });
    expect(made.status).toBe(200);
    device.settings.origin = new URL(REDIRECT).origin;
    return device;
  }

  describe('a passkey', () => {
    const without = ({ email: _email, signInValue: _value, ...asked }: Record<string, unknown>) =>
      asked;

    it('signs in from the app’s page, with no second step, once', async () => {
      const world = await setUp();
      const { auth, direct, app, asked, person, keys, client } = world;
      const device = await withPasskey(auth, person.jar);
      await withSecondStep(auth, person.jar);
      const begun = await direct.startPasskey(app, without(asked()));
      expectMatchesContract('startDirectPasskey', 200, begun);
      expect(begun.rpId).toBe(RP_ID);
      const response = device.authenticate(begun);
      const answer = await direct.answerPasskey(app, {
        continuation: begun.continuation,
        response,
      });
      expectMatchesContract('answerDirectPasskey', 200, answer);
      if (answer.outcome !== 'signed-in') throw new Error(answer.outcome);
      const tokens = await exchangeCode(auth, client, answer.code, keys.verifier);
      const { payload } = verifyJwt(String(tokens.body.id_token), await publishedKeys(auth));
      expect(payload.sub).toBe(await world.idOf(person.email));
      expect(await direct.check(app, String(payload.sid))).toMatchObject({ live: true });
      const again = { continuation: begun.continuation, response };
      expect(await wrong(() => direct.answerPasskey(app, again))).toEqual([
        401,
        'continuation_expired',
      ]);
    });

    it('is refused alike from core’s page or another site, not unlocked, unknown, or for another challenge', async () => {
      const { auth, direct, app, asked, person, sessions } = await setUp();
      const device = await withPasskey(auth, person.jar);
      const before = await sessions();
      const own = device.settings.origin;
      const tries: [VirtualAuthenticator, () => void, boolean][] = [
        [device, () => (device.settings.origin = BASE_URL), false],
        [device, () => (device.settings.origin = 'https://evil.example'), false],
        [device, () => (device.settings.userVerified = false), false],
        [device, () => undefined, true],
        [new VirtualAuthenticator({ origin: own }), () => undefined, false],
      ];
      for (const [with_, change, tamper] of tries) {
        device.settings = { ...device.settings, origin: own, userVerified: true };
        change();
        const { continuation, ...options } = await direct.startPasskey(app, without(asked()));
        const response = with_.authenticate(options, tamper);
        expect(await wrong(() => direct.answerPasskey(app, { continuation, response }))).toEqual([
          401,
          'access_denied',
        ]);
      }
      device.settings = { ...device.settings, origin: own, userVerified: true };
      const first = await direct.startPasskey(app, without(asked()));
      const second = await direct.startPasskey(app, without(asked()));
      const crossed = {
        continuation: first.continuation,
        response: device.authenticate(second),
      };
      expect((await wrong(() => direct.answerPasskey(app, crossed)))[0]).toBe(401);
      expect(await sessions()).toBe(before);
    });

    it('holds the rules of every session: a deactivated account, and an operator', async () => {
      const { auth, direct, app, asked, owner, person, sessions, idOf, state } = await setUp();
      const answer = async (device: VirtualAuthenticator) => {
        const { continuation, ...options } = await direct.startPasskey(app, without(asked()));
        return direct.answerPasskey(app, { continuation, response: device.authenticate(options) });
      };
      const owners = await withPasskey(auth, owner.jar);
      const before = await sessions();
      expect(await answer(owners)).toEqual({ outcome: 'continue-on-core' });
      expect(await sessions()).toBe(before);
      state.operatorsAllowed = true;
      expect((await answer(owners)).outcome).toBe('signed-in');
      const persons = await withPasskey(auth, person.jar);
      await db.run('update users set deactivated_at = ? where id = ?', [
        db.family === 'postgres' ? new Date() : Date.now(),
        await idOf(person.email),
      ]);
      expect(await wrong(() => answer(persons))).toEqual([403, 'account_deactivated']);
    });

    it('and a second step do not answer for each other, nor for another app', async () => {
      const { auth, direct, app, asked, person } = await setUp();
      const device = await withPasskey(auth, person.jar);
      const { code } = await withSecondStep(auth, person.jar);
      const begun = await direct.startPasskey(app, without(asked()));
      const over = [401, 'continuation_expired'];
      const step = { continuation: begun.continuation, method: 'totp', code: await code() };
      expect(await wrong(() => direct.secondStep(app, step))).toEqual(over);
      const response = device.authenticate(begun);
      const answered = { continuation: begun.continuation, response };
      const other = { ...app, clientId: 'another' };
      expect(await wrong(() => direct.answerPasskey(other, answered))).toEqual(over);
      const waiting = await direct.start(app, asked());
      if (waiting.outcome !== 'second-step') throw new Error(waiting.outcome);
      const mixed = { continuation: waiting.continuation, response };
      expect(await wrong(() => direct.answerPasskey(app, mixed))).toEqual(over);
    });

    it('is reached by no request, and core’s own page still takes only its own origin', async () => {
      const { auth, person } = await setUp();
      const device = await withPasskey(auth, person.jar);
      for (const path of ['/open-with-direct-passkey', '/openWithDirectPasskey', '/']) {
        const made = await call(auth, 'POST', path, { body: { challenge: 'x' } });
        expect(made.status).toBe(404);
      }
      const jar = new Jar();
      const options = await call(auth, 'GET', '/passkey/generate-authenticate-options', { jar });
      const response = device.authenticate(options.body as { challenge: string });
      const verified = await call(auth, 'POST', '/passkey/verify-authentication', {
        jar,
        body: { response },
      });
      expect(verified.status).toBeGreaterThanOrEqual(400);
    });

    it('may be asked for on the sites of the apps allowed, and no other', async () => {
      const { auth, owner, client, registry, actor } = await setUp();
      const other = await registerClient(auth, owner.jar, { name: 'Mail' });
      expect(other.clientId).not.toBe(client.clientId);
      const at = new URL(REDIRECT).origin;
      expect(await passkeyOrigins(auth, BASE_URL)).toEqual([at]);
      expect(await passkeyOrigins(auth, at)).toEqual([]);
      await registry.setEnabled(actor, client.clientId, false);
      expect(await passkeyOrigins(auth, BASE_URL)).toEqual([]);
      await registry.setEnabled(actor, client.clientId, true);
      await registry.update(actor, client.clientId, { trusted: false });
      expect(await passkeyOrigins(auth, BASE_URL)).toEqual([]);
    });
  });

  describe('who may ask', () => {
    it('answers a wrong secret, an unknown app, a switched-off one and no credentials alike', async () => {
      const { direct, client, registry, actor } = await setUp();
      const bad = [401, 'invalid_client'];
      expect(await wrong(() => direct.app(basic(client, 'not it')))).toEqual(bad);
      expect(await wrong(() => direct.app(basic({ clientId: 'nobody', secret: 'x' })))).toEqual(
        bad,
      );
      expect(await wrong(() => direct.app(new Request(BASE_URL)))).toEqual(bad);
      const error = await refused(() => direct.app(new Request(BASE_URL)));
      expect(error.headers['www-authenticate']).toContain('Basic');
      await registry.setEnabled(actor, client.clientId, false);
      expect(await wrong(() => direct.app(basic(client)))).toEqual(bad);
    });

    it('refuses an app that is not allowed, and one whose trust was taken away, but lets it sign people out', async () => {
      const { direct, client, registry, actor } = await setUp();
      await registry.update(actor, client.clientId, { trusted: false });
      expect(await wrong(() => direct.app(basic(client)))).toEqual([403, 'direct_sign_in_off']);
      expect((await direct.app(basic(client), { ending: true })).clientId).toBe(client.clientId);
    });

    it('counts an app’s calls', async () => {
      const { direct, client } = await setUp();
      await db.run('delete from rate_limits');
      await direct.app(basic(client));
      await db.run('update rate_limits set count = 600');
      const error = await refused(() => direct.app(basic(client)));
      expect(error.status).toBe(429);
      expect(Number(error.headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('signing in', () => {
    it('gives an ordinary code, whose tokens name the person and a session of the app’s', async () => {
      const { signIn, idOf, person, client, auth } = await setUp();
      const { tokens, claims, sid } = await signIn();
      expect(claims.sub).toBe(await idOf(person.email));
      expect(claims.nonce).toBe('a-nonce-that-is-long');
      const row = (await db.run('select * from direct_sessions')).rows[0];
      expect(row).toMatchObject({ session_id: sid, client_id: client.clientId });
      expect((await refresh(auth, client, String(tokens.refresh_token))).status).toBe(200);
    });

    it('answers a wrong password, an unknown address and no address at all alike, with no session', async () => {
      const { direct, app, asked, sessions } = await setUp();
      const before = await sessions();
      const no = [401, 'access_denied'];
      for (const over of [
        { signInValue: signInValueOf('wrong') },
        { email: 'nobody@sovereign.local' },
        { email: 'not an address' },
      ]) {
        expect(await wrong(() => direct.start(app, asked(over)))).toEqual(no);
      }
      expect(await sessions()).toBe(before);
    });

    it('counts wrong passwords with those made on core’s page', async () => {
      const { direct, app, asked, auth, person } = await setUp();
      for (let i = 0; i < 20; i += 1) {
        await wrong(() => direct.start(app, asked({ signInValue: signInValueOf(`w${i}`) })));
      }
      const error = await refused(() => direct.start(app, asked()));
      expect([error.status, error.code]).toEqual([429, 'rate_limited']);
      const here = await call(auth, 'POST', '/sign-in/email', {
        body: { email: person.email, password: PASSWORD },
      });
      expect(here.status).toBe(429);
    });

    it('refuses what the app may not ask, before any password is tried', async () => {
      const { direct, app, asked, sessions } = await setUp();
      const before = await sessions();
      for (const over of [
        { redirectUri: 'https://elsewhere.sovereign.local/cb' },
        { scope: 'profile' },
        { nonce: 'short' },
        { codeChallenge: 'x' },
        { signInValue: 'a plain password' },
        { device: { userAgent: 'x', more: 1 } },
        { email: undefined },
      ]) {
        expect(await wrong(() => direct.start(app, asked(over)))).toEqual([400, 'invalid_request']);
      }
      expect(await sessions()).toBe(before);
    });

    it('leaves no session behind when the provider refuses the request', async () => {
      const { direct, app, asked, sessions, registry, actor, client } = await setUp();
      await registry.update(actor, client.clientId, { scopes: ['openid', 'profile'] });
      const before = await sessions();
      expect(await wrong(() => direct.start(app, asked()))).toEqual([400, 'invalid_request']);
      expect(await sessions()).toBe(before);
    });

    it('says an unverified address and a deactivated account only to the right password', async () => {
      const { direct, app, asked, person } = await setUp({
        SV_AUTH_REQUIRE_EMAIL_VERIFICATION: 'true',
      });
      const guess = asked({ signInValue: signInValueOf('wrong') });
      expect(await wrong(() => direct.start(app, guess))).toEqual([401, 'access_denied']);
      expect(await wrong(() => direct.start(app, asked()))).toEqual([403, 'email_not_verified']);
      const now = db.family === 'postgres' ? new Date() : Date.now();
      await db.run('update users set email_verified = ?, deactivated_at = ? where email = ?', [
        db.family === 'postgres' ? true : 1,
        now,
        person.email,
      ]);
      expect(await wrong(() => direct.start(app, guess))).toEqual([401, 'access_denied']);
      expect(await wrong(() => direct.start(app, asked()))).toEqual([403, 'account_deactivated']);
    });

    it('shows the session as the app’s, with the device it reported, and records it', async () => {
      const { signIn, idOf, person } = await setUp();
      const { sid } = await signIn({
        device: {
          userAgent:
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
          ipAddress: '203.0.113.9',
        },
      });
      const userId = await idOf(person.email);
      const shown = (await listSessions(db, userId, 'none')).find(({ id }) => id === sid);
      expect(shown?.device).toMatch(/^Ledger, direct sign-in \(Chrome/);
      expect(shown?.ipAddress).toBe('203.0.113.9');
      const items = await new ActivityService(db).list(userId);
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ appName: 'Ledger' });
    });

    it('ends the session it replaces, and no other', async () => {
      const { signIn, sessions, owner, state, idOf } = await setUp();
      const first = await signIn();
      const before = await sessions();
      const second = await signIn({ replaces: first.sid });
      expect(await sessions()).toBe(before);
      expect(second.sid).not.toBe(first.sid);
      // Somebody else's, and one opened on core's page, are ignored.
      const own = String(
        (await db.run('select id from sessions where user_id = ?', [await idOf(owner.email)]))
          .rows[0]?.id,
      );
      await signIn({ replaces: own });
      state.operatorsAllowed = true;
      await signIn({ email: owner.email, replaces: second.sid });
      expect(await sessions()).toBe(before + 2);
    });
  });

  describe('operators', () => {
    it('are sent to core after the right password, with no session, unless the owner allows it', async () => {
      const { direct, app, asked, sessions, person, state, signIn } = await setUp();
      await db.run('update users set role = ? where email = ?', [ROLE_ADMIN, person.email]);
      const before = await sessions();
      const wrongOne = asked({ signInValue: signInValueOf('wrong') });
      expect(await wrong(() => direct.start(app, wrongOne))).toEqual([401, 'access_denied']);
      // More often than wrong passwords may be tried: the right one is not counted as wrong.
      for (let i = 0; i < 22; i += 1) {
        expect(await direct.start(app, asked())).toEqual({ outcome: 'continue-on-core' });
      }
      expect(await sessions()).toBe(before);
      state.operatorsAllowed = true;
      expect((await signIn()).sid).toBeTruthy();
    });

    it('still sign in on core’s own page', async () => {
      const { auth, owner } = await setUp();
      const reply = await call(auth, 'POST', '/sign-in/email', {
        body: { email: owner.email, password: PASSWORD },
      });
      expect(reply.status).toBe(200);
    });
  });

  describe('the second step', () => {
    async function waiting() {
      const all = await setUp();
      const step = await withSecondStep(all.auth, all.person.jar);
      const before = await all.sessions();
      const answer = await all.direct.start(all.app, all.asked());
      expectMatchesContract('startDirectSignIn', 200, answer);
      if (answer.outcome !== 'second-step') throw new Error(answer.outcome);
      expect(await all.sessions()).toBe(before);
      const reply = (method: string, code: string, app = all.app) =>
        all.direct.secondStep(app, { continuation: answer.continuation, method, code });
      return { ...all, step, reply, continuation: answer.continuation, before };
    }

    it('is asked for, and a right code signs in; the continuation is spent and was kept only as a digest', async () => {
      const { reply, step, continuation, auth, client, keys } = await waiting();
      const kept = JSON.stringify((await db.run('select * from direct_sign_ins')).rows);
      expect(kept).not.toContain(continuation);
      expect(kept).not.toContain(PASSWORD);
      const answer = await reply('totp', await step.code());
      expectMatchesContract('continueDirectSignIn', 200, answer);
      if (answer.outcome !== 'signed-in') throw new Error(answer.outcome);
      expect((await exchangeCode(auth, client, answer.code, keys.verifier)).status).toBe(200);
      expect(await wrong(async () => reply('totp', await step.code()))).toEqual([
        401,
        'continuation_expired',
      ]);
    });

    it('takes a backup code, once', async () => {
      const { reply, step } = await waiting();
      expect((await reply('backup-code', step.backup[0] ?? '')).outcome).toBe('signed-in');
    });

    it('may be answered again after a wrong code, until too many were wrong', async () => {
      const { reply, step, sessions, before } = await waiting();
      expect(await wrong(() => reply('totp', '000000'))).toEqual([401, 'access_denied']);
      expect((await reply('totp', await step.code())).outcome).toBe('signed-in');
      expect(await sessions()).toBe(before + 1);
    });

    it('ends after too many wrong codes, even for the right one', async () => {
      const { reply, step, sessions, before } = await waiting();
      const answers: unknown[] = [];
      for (let i = 0; i < 12; i += 1) answers.push((await wrong(() => reply('totp', '000000')))[1]);
      expect(answers).toContain('access_denied');
      expect(answers.at(-1)).not.toBe('access_denied');
      expect((await refused(async () => reply('totp', await step.code()))).status).toBeGreaterThan(
        400,
      );
      expect(await sessions()).toBe(before);
    });

    it('is no use to another app, and none after ten minutes', async () => {
      const { reply, step, app, state } = await waiting();
      expect(
        await wrong(async () => reply('totp', await step.code(), { ...app, clientId: 'other' })),
      ).toEqual([401, 'continuation_expired']);
      state.now += CONTINUATION_MS + 1;
      expect(await wrong(async () => reply('totp', await step.code()))).toEqual([
        401,
        'continuation_expired',
      ]);
    });

    it('does not open a session for someone made an operator in between', async () => {
      const { reply, step, person, sessions, before } = await waiting();
      await db.run('update users set role = ? where email = ?', [ROLE_ADMIN, person.email]);
      expect(await reply('totp', await step.code())).toEqual({ outcome: 'continue-on-core' });
      expect(await sessions()).toBe(before);
    });
  });

  describe('the session afterwards', () => {
    it('is live, with the claims as they are now', async () => {
      const { direct, app, signIn, person } = await setUp();
      const { sid } = await signIn({ scope: 'openid profile' });
      await db.run('update users set name = ? where email = ?', ['Ada L', person.email]);
      const answer = await direct.check(app, sid);
      expectMatchesContract('checkDirectSession', 200, answer);
      expect(answer).toMatchObject({ live: true, claims: { name: 'Ada L' } });
      expect(JSON.stringify(answer)).not.toContain(person.email);
    });

    it('is kept open by a check', async () => {
      const { direct, app, signIn } = await setUp();
      const { sid } = await signIn();
      const day = 24 * 60 * 60 * 1000;
      const at = (ms: number) => (db.family === 'postgres' ? new Date(ms) : ms);
      const now = Date.now();
      // As it is six days after it was last used.
      await db.run('update sessions set updated_at = ?, expires_at = ? where id = ?', [
        at(now - 6 * day),
        at(now + day),
        sid,
      ]);
      expect((await direct.check(app, sid)).live).toBe(true);
      const row = (await db.run('select expires_at from sessions where id = ?', [sid])).rows[0];
      expect(new Date(row?.expires_at as number | Date).getTime()).toBeGreaterThan(now + 6 * day);
    });

    it('is not live for another app, for a session of core’s page, or once it has run out', async () => {
      const { direct, app, signIn, idOf, owner } = await setUp();
      const { sid } = await signIn();
      expect(await direct.check({ ...app, clientId: 'other' }, sid)).toEqual({ live: false });
      const own = (
        await db.run('select id from sessions where user_id = ?', [await idOf(owner.email)])
      ).rows[0]?.id;
      expect(await direct.check(app, String(own))).toEqual({ live: false });
      await db.run('update sessions set expires_at = ? where id = ?', [
        db.family === 'postgres' ? new Date(1) : 1,
        sid,
      ]);
      expect(await direct.check(app, sid)).toEqual({ live: false });
    });

    it('ends when the app says so, with its tokens, and only for that app', async () => {
      const { direct, app, signIn, auth, client, settled } = await setUp();
      const { sid, tokens } = await signIn({ scope: 'openid' });
      expect(await direct.end({ ...app, clientId: 'other' }, sid)).toBe(false);
      expect((await direct.check(app, sid)).live).toBe(true);
      expect(await direct.end(app, sid)).toBe(true);
      await settled();
      expect(await direct.check(app, sid)).toEqual({ live: false });
      expect(await direct.end(app, sid)).toBe(false);
      const row = (await db.run('select revoked from oauth_access_tokens')).rows[0];
      expect(row === undefined || row.revoked !== null).toBe(true);
      expect(tokens.access_token).toBeTruthy();
      expect(client.clientId).toBe(app.clientId);
      expect(auth).toBeTruthy();
    });

    it('ends when the person takes the app’s access away, and when the app is removed', async () => {
      const { direct, app, signIn, idOf, person, registry, actor, sessions } = await setUp();
      const before = await sessions();
      const first = await signIn();
      await removeAccess(db, await idOf(person.email), app.clientId);
      expect(await direct.check(app, first.sid)).toEqual({ live: false });
      await signIn();
      await registry.remove(actor, app.clientId);
      expect(await sessions()).toBe(before);
    });

    it('gives nobody single sign-on: a browser without core’s cookie is still asked', async () => {
      const { auth, client, signIn } = await setUp();
      await signIn();
      const asked = await authorize(auth, new Jar(), client);
      expect(asked.code).toBeUndefined();
      expect(asked.location).toContain('/sign-in');
    });
  });

  describe('the person’s keys, in the app’s page (core-app §5.7)', () => {
    const KEY = (n: number) => Buffer.alloc(32, n).toString('base64url');
    const record = (tag: string) => JSON.stringify({ suite: 1, nonce: 'n', ciphertext: tag });
    const account = {
      suite: 1,
      unlockSalt: KEY(1),
      signingPublic: KEY(2),
      signingPrivate: record('signing'),
    };
    const password = { id: 'first', record: record('password') };
    const appKeys = {
      appKey: record('app'),
      identity: record('identity'),
      signature: 'S'.repeat(86),
    };

    async function open() {
      const world = await setUp();
      const { sid, claims } = await world.signIn();
      const clock = { now: Date.now() };
      const vault = new DirectVault(db, () => clock.now);
      const who = {
        userId: String(claims.sub),
        clientId: world.client.clientId,
        scopes: ['keys'],
        sessionId: sid,
      };
      return { ...world, vault, who, clock };
    }

    it('are set up, read and added to, as the contract has it', async () => {
      const { vault, who } = await open();
      const empty = await vault.read(who);
      expectMatchesContract('getMyVault', 200, empty);
      expect(empty).toEqual({ sub: who.userId, account: null, waysIn: [], kit: null, app: null });
      await vault.setUp(who, { account, password });
      await vault.putApp(who, appKeys);
      await vault.keepKit(who, { record: record('kit') });
      const full = await vault.read(who);
      expectMatchesContract('getMyVault', 200, full);
      expect(full).toMatchObject({
        account: { ...account, kitConfirmed: true },
        waysIn: [{ way: 'password', ...password }],
        app: appKeys,
      });
      expect(full.kit).toBe(record('kit'));
    });

    it('are answered only to a token of a direct session of this app, for five minutes', async () => {
      const { vault, who, clock } = await open();
      const closed = [403, 'sign_in_again'];
      const { sessionId: _sessionId, ...without } = who;
      expect(await wrong(() => vault.read(without))).toEqual(closed);
      expect(await wrong(() => vault.read({ ...who, clientId: 'another' }))).toEqual(closed);
      expect(await wrong(() => vault.read({ ...who, userId: 'another' }))).toEqual(closed);
      // A session of core's own page, for the same person.
      const { rows } = await db.run(
        'select id from sessions where user_id = ? and id not in (select session_id from direct_sessions)',
        [who.userId],
      );
      expect(rows).toHaveLength(1);
      const sessionId = String(rows[0]?.id);
      expect(await wrong(() => vault.read({ ...who, sessionId }))).toEqual(closed);
      clock.now += VAULT_OPEN_MS + 1000;
      expect(await wrong(() => vault.read(who))).toEqual(closed);
      expect(await wrong(() => vault.setUp(who, { account, password }))).toEqual(closed);
      expect(await wrong(() => vault.keepKit(who, { record: record('kit') }))).toEqual(closed);
      expect(await wrong(() => vault.putApp(who, appKeys))).toEqual(closed);
    });

    it.each([{ directSignIn: false }, { trusted: false }])(
      'close at once when an operator changes the app to %o',
      async (change) => {
        const { vault, who, registry, actor, client } = await open();
        await vault.read(who);
        await registry.update(actor, client.clientId, change);
        const closed = [403, 'sign_in_again'];
        expect(await wrong(() => vault.read(who))).toEqual(closed);
        expect(await wrong(() => vault.setUp(who, { account, password }))).toEqual(closed);
      },
    );

    it('never replace what is there, and show no other app’s row or way in', async () => {
      const { vault, who } = await open();
      const conflict = [409, 'conflict'];
      expect(await wrong(() => vault.putApp(who, appKeys))).toEqual(conflict);
      expect(await wrong(() => vault.keepKit(who, { record: record('kit') }))).toEqual(conflict);
      await vault.setUp(who, { account, password });
      const own = new KeyVault(db);
      await own.putApp(who.userId, { clientId: 'mail', ...appKeys, appKey: record('mail') });
      await own.confirmKit(who.userId, record('kept'));
      expect(await wrong(() => vault.setUp(who, { account, password }))).toEqual(conflict);
      expect(await wrong(() => vault.keepKit(who, { record: record('other') }))).toEqual(conflict);
      const kit = (await own.read(who.userId)).waysIn.find((wayIn) => wayIn.way === 'kit');
      expect(kit?.record).toBe(record('kept'));
      const seen = await vault.read(who);
      expect(seen.app).toBeNull();
      expect(JSON.stringify(seen)).not.toContain('mail');
      expect(seen.waysIn.map((wayIn) => wayIn.way)).toEqual(['password']);
      await vault.putApp(who, appKeys);
      expect(await wrong(() => vault.putApp(who, appKeys))).toEqual(conflict);
    });

    it('take a new password’s way in only where a kit is kept, in place of the old ones', async () => {
      const { vault, who, clock } = await open();
      const next = { id: 'second', record: record('second') };
      await vault.setUp(who, { account, password });
      expect(await wrong(() => vault.replacePassword(who, next))).toEqual([409, 'conflict']);
      await vault.keepKit(who, { record: record('kit') });
      expect(await wrong(() => vault.replacePassword(who, { ...next, record: 'x' }))).toEqual([
        400,
        'invalid_request',
      ]);
      await vault.replacePassword(who, next);
      const seen = await vault.read(who);
      expect(seen.waysIn).toEqual([{ way: 'password', ...next }]);
      expect(seen.kit).toBe(record('kit'));
      clock.now += VAULT_OPEN_MS + 1000;
      expect(await wrong(() => vault.replacePassword(who, next))).toEqual([403, 'sign_in_again']);
    });

    it('refuse what is not a record', async () => {
      const { vault, who } = await open();
      const bad = [400, 'invalid_request'];
      for (const body of [
        {},
        { account, password: { id: 'first', record: 'not json' } },
        { account: { ...account, unlockSalt: 'short' }, password },
        { account: { ...account, suite: 2 }, password },
        { account, password: { ...password, way: 'escrow' } },
      ]) {
        expect(await wrong(() => vault.setUp(who, body))).toEqual(bad);
      }
      expect((await vault.read(who)).account).toBeNull();
    });
  });
}
