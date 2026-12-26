import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { connect, migrate, type Database } from '@sovereignfs/database';
import { createSovereign } from '@sovereignfs/sdk';
import { createFakeCore, memorySessionStore } from '@sovereignfs/sdk/testing';
import { betterAuth } from 'better-auth';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  changeDirectPassword,
  directSignInClient,
  emailedLink,
  passkeysWork,
  requestPasswordReset,
  resetPassword,
  signInWithDirectPasskey,
  signInWithPassword,
  signUp,
  verifySecondStep,
  type DirectAccountOptions,
} from '../client/index';
import {
  checkWithCore,
  CORE_SIGN_IN_MIGRATIONS_TABLE,
  coreSignInMigrations,
  coreSignOutUrl,
  directSignIn,
  endWithCore,
  needsCoreCheck,
  signedInUser,
  sovereignSignIn,
} from '../core/index';
import {
  ACCOUNT_MIGRATIONS_TABLE,
  accountMigrations,
  accountTables,
  createAuthPreset,
  resolveAuthSettings,
  resolveWaysIn,
  signUpPolicy,
} from '../server/index';
import { passwordProblems } from '../index';

// Core's accounts on the app's own page (auth.md §8.3), end to end in one process: the page's own functions, the app's better-auth with
// the plugin, and the SDK against its fake core.
const APP = 'https://ledger.sovereign.local';
const VALUE = `svp1.${'A'.repeat(43)}`;
const WRONG = `svp1.${'A'.repeat(42)}E`;
const EMAIL = 'ada@example.com';
const HOUR = 3_600_000;
const opened: { db: Database; folder: string }[] = [];

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const { db, folder } of opened.splice(0)) {
    await db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

async function world(options: { localAccounts?: boolean; capabilities?: string[] } = {}) {
  const folder = mkdtempSync(path.join(tmpdir(), 'sv-auth-direct-'));
  const file = path.join(folder, 'app.db');
  const db = await connect({ dialect: 'sqlite', url: `file:${file}`, path: file });
  opened.push({ db, folder });
  await migrate(db, accountMigrations('sqlite'), { table: ACCOUNT_MIGRATIONS_TABLE });
  await migrate(db, coreSignInMigrations('sqlite'), { table: CORE_SIGN_IN_MIGRATIONS_TABLE });

  const core = createFakeCore({
    url: 'https://core.sovereign.local',
    ...(options.capabilities
      ? { api: { versions: ['v1'], capabilities: options.capabilities } }
      : {}),
  });
  core.addPerson({ sub: 'u1', name: 'Ada Lovelace', email: EMAIL });
  core.addPerson({ sub: 'u2', name: 'Bea', email: 'bea@example.com' });
  core.setSignIn('u1', { signInValue: VALUE });
  core.setSignIn('u2', { signInValue: VALUE });
  const sent: string[] = [];
  const tokens = new Map<string, string>();
  const sovereign = createSovereign({
    appUrl: APP,
    coreUrl: core.url,
    ...core.credentials,
    redirectPath: '/api/auth/callback/sovereign',
    sessionStore: memorySessionStore(),
    scopes: ['openid', 'profile', 'email', 'offline_access', 'keys'],
    tokenStore: {
      read: (sub) => tokens.get(sub),
      write: (sub, next) => {
        tokens.set(sub, next);
        return true;
      },
    },
    fetch: async (input, init) => {
      if (String(input).endsWith('/api/v1/sign-in')) sent.push(String(init?.body));
      return core.fetch(input, init);
    },
    environment: { now: () => Date.now(), sleep: async () => undefined, random: () => 0 },
  });
  const auth = betterAuth(
    createAuthPreset({
      appName: 'Ledger',
      database: db,
      tables: accountTables('sqlite'),
      settings: resolveAuthSettings(
        {
          url: APP,
          authSecret: { reveal: () => 'a-secret-of-at-least-thirty-two-characters' },
          authTrustedOrigins: [],
          authTrustedProxies: [],
          authCookieDomain: undefined,
          authPasswordMinLength: 8,
          authPasswordRequireUppercase: false,
          authPasswordRequireLowercase: false,
          authPasswordRequireNumber: false,
          authPasswordRequireSymbol: false,
          authRequireEmailVerification: false,
          authWebauthnRpId: undefined,
          authWebauthnRpName: undefined,
          authWebauthnOrigin: [],
        },
        { prefix: 'LEDGER', appName: 'Ledger' },
      ),
      mail: {
        unavailable: () => Promise.resolve(undefined),
        verification: () => Promise.resolve(),
        passwordReset: () => Promise.resolve(),
        accountCreated: () => Promise.resolve(),
      },
      registration: signUpPolicy(db, 'closed'),
      localAccounts: options.localAccounts ?? false,
      plugins: [
        sovereignSignIn({ sovereign, database: db }),
        directSignIn({ sovereign, database: db }),
      ],
    }),
  );

  /** A browser on the app's page: it keeps the app's cookies and sends its own origin. */
  function browser() {
    const jar = new Map<string, string>();
    const answers: Response[] = [];
    const cookie = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const go = async (address: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (jar.size > 0) headers.set('cookie', cookie());
      if (init.method === 'POST' && !headers.has('origin')) headers.set('origin', APP);
      headers.set('user-agent', 'Mozilla/5.0 Chrome/140 Macintosh');
      headers.set('x-forwarded-for', '203.0.113.7');
      const response = await auth.handler(new Request(new URL(address, APP), { ...init, headers }));
      for (const line of response.headers.getSetCookie()) {
        const [pair = ''] = line.split(';');
        const at = pair.indexOf('=');
        if (/Max-Age=0\b/i.test(line)) jar.delete(pair.slice(0, at));
        else jar.set(pair.slice(0, at), pair.slice(at + 1));
      }
      answers.push(response.clone());
      return response;
    };
    const client = directSignInClient();
    const as = <T>(run: () => Promise<T>) => {
      vi.stubGlobal('fetch', (address: string, init?: RequestInit) => go(address, init));
      return run();
    };
    return {
      client,
      as,
      go,
      cookie,
      answers,
      salt: () => as(() => client.readSalt()),
      instance: () => as(() => client.instance()),
      signIn: (value = VALUE, email = EMAIL) =>
        as(() =>
          signInWithPassword(
            client,
            () => Promise.resolve({ signIn: value, secret: {} as never }),
            { email, password: 'correct horse battery' },
          ),
        ),
      secondStep: (code: string, backup = false) =>
        as(() => verifySecondStep(client, { code, backup })),
      session: () => auth.api.getSession({ headers: new Headers({ cookie: cookie() }) }),
    };
  }
  const row = async (sessionId: string) =>
    (await db.run('select * from sv_core_sign_ins where session_id = ?', [sessionId])).rows[0];
  return { db, core, auth, sovereign, browser, sent, row };
}

describe('signing in on the app’s own page with a core account (auth.md §8.3)', () => {
  it('opens the app’s own session for the account linked to core’s sub, and tells core of the browser', async () => {
    const { browser, db, sent } = await world();
    const page = browser();
    expect((await page.signIn()).outcome).toBe('signed-in');
    expect((await page.session())?.user).toMatchObject({ email: EMAIL, name: 'Ada Lovelace' });
    const { rows } = await db.run('select provider_id, account_id from accounts');
    expect(rows).toEqual([{ provider_id: 'sovereign', account_id: 'u1' }]);
    expect(JSON.parse(sent[0] ?? '{}')).toMatchObject({
      device: { userAgent: expect.stringContaining('Chrome'), ipAddress: '203.0.113.7' },
    });
  });

  it('gives the page core’s salt and the instance’s name', async () => {
    const { browser, core } = await world();
    const page = browser();
    const branding = (await (
      await core.fetch(`${core.url}/.well-known/sovereign-instance`)
    ).json()) as { name: string; instanceId?: string };
    expect((await page.instance()).name).toBe(branding.name);
    if (branding.instanceId) expect(await page.salt()).toHaveLength(32);
  });

  it('answers a wrong address, a wrong password and a value that is none alike', async () => {
    const { browser, sent } = await world();
    const page = browser();
    const answers = [
      await page.signIn(WRONG),
      await page.signIn(VALUE, 'nobody@example.com'),
      await page.signIn('correct horse battery'),
    ];
    for (const answer of answers) {
      expect(answer).toEqual({
        outcome: 'refused',
        message: 'The email or password is incorrect.',
      });
    }
    // What was not a sign-in value went no further than the app.
    expect(sent.join()).not.toContain('correct horse');
    expect(await page.session()).toBeNull();
  });

  it('asks for the second step, whose continuation the page never sees', async () => {
    const { browser, core } = await world();
    core.setSignIn('u1', { signInValue: VALUE, secondStep: '123456' });
    const page = browser();
    expect((await page.signIn()).outcome).toBe('second-step');
    expect(await page.answers[0]?.json()).toEqual({
      twoFactorRedirect: true,
      methods: ['totp', 'backup-code'],
    });
    const cookie = page.answers[0]?.headers.getSetCookie().join() ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Max-Age=600/i);
    expect(await page.session()).toBeNull();
    expect((await page.secondStep('000000')).outcome).toBe('refused');
    expect((await page.secondStep('123456')).outcome).toBe('signed-in');
    expect((await page.session())?.user.email).toBe(EMAIL);
    // Used up, and nobody without one gets in.
    expect((await page.secondStep('123456')).outcome).toBe('over');
    expect((await browser().secondStep('123456')).outcome).toBe('over');
  });

  it('sends the person on to core when core says so, or when the app may not do this there', async () => {
    const { browser, core } = await world();
    core.setSignIn('u1', { signInValue: VALUE, continueOnCore: true });
    const page = browser();
    expect(await page.signIn()).toEqual({ outcome: 'continue-on-core' });
    expect(await page.session()).toBeNull();
    const older = await world({ capabilities: ['directory'] });
    expect(await older.browser().signIn()).toEqual({ outcome: 'continue-on-core' });
  });

  it('says that core could not be reached, not that the password was wrong', async () => {
    const { browser, core } = await world();
    core.fail({ kind: 'down' });
    expect(await browser().signIn()).toMatchObject({
      outcome: 'refused',
      message: expect.stringContaining('could not be reached'),
    });
  });

  it('refuses another site, and a request that does not say where it is from', async () => {
    const { browser, sent, auth } = await world();
    const body = JSON.stringify({ email: EMAIL, password: VALUE });
    const headers = { 'content-type': 'application/json' };
    const elsewhere = await browser().go('/api/auth/sv/direct/sign-in', {
      method: 'POST',
      headers: { ...headers, origin: 'https://evil.example' },
      body,
    });
    const silent = await auth.handler(
      new Request(`${APP}/api/auth/sv/direct/sign-in`, { method: 'POST', headers, body }),
    );
    expect([elsewhere.status, silent.status]).toEqual([403, 403]);
    expect(sent).toEqual([]);
  });

  it('limits the page by network address', async () => {
    const { browser } = await world();
    const page = browser();
    for (let i = 0; i < 10; i += 1) await page.signIn(WRONG);
    expect(await page.signIn()).toMatchObject({
      outcome: 'refused',
      message: 'Too many attempts. Wait a minute, then try again.',
    });
  });

  it('puts a new session in place of the one before, here and at core', async () => {
    const { browser, sovereign, row } = await world();
    const page = browser();
    await page.signIn();
    const first = (await page.session())?.session.id as string;
    const sid = String((await row(first))?.sid);
    await page.signIn();
    const second = (await page.session())?.session.id as string;
    expect(second).not.toBe(first);
    expect(await row(first)).toBeUndefined();
    expect(await sovereign.auth.checkSession(sid)).toBeNull();
    // Another person on the same browser: the first one's session at core ends too.
    const other = String((await row(second))?.sid);
    await page.signIn(VALUE, 'bea@example.com');
    expect(await sovereign.auth.checkSession(other)).toBeNull();
  });

  it('joins no account by its address, and leaves no session at core behind', async () => {
    const { browser, db, core, sovereign } = await world();
    await db.run(
      "insert into users (id, name, email, email_verified, two_factor_enabled, created_at, updated_at) values ('local', 'Ada', ?, 1, 0, 0, 0)",
      [EMAIL],
    );
    expect((await browser().signIn()).outcome).toBe('refused');
    expect(await sovereign.auth.checkSession(core.sessionIdOf('u1') as string)).toBeNull();
  });

  it('is refused beside accounts of the app’s own, in the plugin and in the settings', async () => {
    const { auth } = await world({ localAccounts: true });
    await expect(auth.$context).rejects.toThrow(/localAccounts: false/);
    expect(resolveWaysIn({ coreUrl: 'https://core.test', direct: 'true' })).toMatchObject({
      local: false,
      direct: true,
    });
    expect(resolveWaysIn({ coreUrl: 'https://core.test' }).direct).toBe(false);
    for (const wrong of [
      { coreUrl: 'https://core.test', direct: 'true', local: 'true' },
      { direct: 'true' },
      { coreUrl: 'https://core.test', direct: 'yes' },
    ]) {
      expect(() => resolveWaysIn(wrong)).toThrow(/CORE_DIRECT/);
    }
  });
});

describe('the person’s keys, for the page (core-app §5.7)', () => {
  const KEY = Buffer.alloc(32, 1).toString('base64url');
  const record = JSON.stringify({ suite: 1, nonce: 'n', ciphertext: 'c' });
  const setUp = {
    op: 'set-up',
    account: { suite: 1, unlockSalt: KEY, signingPublic: KEY, signingPrivate: record },
    password: { id: 'first', record },
  };
  const VAULT = '/api/auth/sv/direct/vault';
  const post = (body: unknown, headers: Record<string, string> = {}) => ({
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

  it('are passed between the page and core as the person of the session, and added once', async () => {
    const { browser } = await world();
    const page = browser();
    await page.signIn();
    expect(await (await page.go(VAULT)).json()).toMatchObject({ sub: 'u1', account: null });
    expect((await page.go(VAULT, post(setUp))).status).toBe(200);
    expect((await page.go(VAULT, post(setUp))).status).toBe(409);
    const read = await page.go(VAULT);
    expect(read.headers.get('cache-control')).toBe('no-store');
    expect(await read.json()).toMatchObject({ account: { signingPrivate: record } });
    expect((await page.go(VAULT, post({ op: 'keep-kit', record }))).status).toBe(200);
    // Nothing else can be asked for through it.
    expect((await page.go(VAULT, post({ op: 'remove-way-in' }))).status).toBe(400);
  });

  it('are given to nobody else: another site, no session, or a session that came through core’s page', async () => {
    const { browser, core } = await world();
    const page = browser();
    expect((await page.go(VAULT)).status).toBe(401);
    await page.signIn();
    const evil = post(setUp, { origin: 'https://evil.example' });
    expect((await page.go(VAULT, evil)).status).toBe(403);
    expect((await page.go(VAULT, { headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(
      404,
    );
    const through = browser();
    const start = await through.go('/api/auth/sign-in/sovereign');
    await through.go(core.authorize(start.headers.get('location') as string, 'u1'));
    expect(await through.session()).not.toBeNull();
    expect((await through.go(VAULT)).status).toBe(401);
  });
});

describe('the session afterwards', () => {
  async function signedIn() {
    const made = await world();
    const page = made.browser();
    await page.signIn();
    const sessionId = (await page.session())?.session.id as string;
    const check = (now?: number) => checkWithCore({ ...made, database: made.db }, sessionId, now);
    return { ...made, page, sessionId, check };
  }

  it('is checked by the server: who the person is now, kept on the session', async () => {
    const { page, sessionId, check, core, db } = await signedIn();
    const later = Date.now() + HOUR;
    expect(await needsCoreCheck(db, sessionId, later)).toBe(true);
    core.addPerson({ sub: 'u1', name: 'Ada King', email: EMAIL });
    expect(await check(later)).toBe('live');
    expect(await needsCoreCheck(db, sessionId, later)).toBe(false);
    const session = await page.session();
    expect(session?.user.name).toBe('Ada King');
    expect(await signedInUser(db, session as NonNullable<typeof session>)).toMatchObject({
      sub: 'u1',
      name: 'Ada King',
    });
  });

  it('ends here when it ended at core', async () => {
    const { page, check, core, row, sessionId } = await signedIn();
    core.endDirectSession(String((await row(sessionId))?.sid));
    expect(await check()).toBe('ended');
    expect(await page.session()).toBeNull();
  });

  it('goes on while core cannot be reached, asked about once a minute, for six days', async () => {
    const { page, check, core, db, sessionId } = await signedIn();
    const start = Date.now();
    core.fail({ kind: 'down' });
    const due = start + HOUR;
    expect(await check(due)).toBe('unanswered');
    expect(await needsCoreCheck(db, sessionId, due + 30_000)).toBe(false);
    expect(await needsCoreCheck(db, sessionId, due + 60_000)).toBe(true);
    expect(await check(start + 5 * 24 * HOUR)).toBe('unanswered');
    expect(await page.session()).not.toBeNull();
    expect(await check(start + 6 * 24 * HOUR + 1000)).toBe('ended');
    expect(await page.session()).toBeNull();
  });

  it('is ended at core by the server when the person signs out, never by the browser', async () => {
    const { db, sovereign, core, sessionId, row } = await signedIn();
    expect(await coreSignOutUrl(db, sovereign, sessionId)).toBeUndefined();
    const sid = String((await row(sessionId))?.sid);
    core.fail({ kind: 'down' });
    expect(await endWithCore(db, sovereign, sessionId)).toBe('unreachable');
    core.heal();
    expect(await endWithCore(db, sovereign, sessionId)).toBe('ended');
    expect(await sovereign.auth.checkSession(sid)).toBeNull();
  });

  it('leaves a session that came through core’s own page to the browser', async () => {
    const { browser, core, db, auth, sovereign } = await world();
    const page = browser();
    const start = await page.go('/api/auth/sign-in/sovereign');
    await page.go(core.authorize(start.headers.get('location') as string, 'u1'));
    const sessionId = (await page.session())?.session.id as string;
    expect(await checkWithCore({ database: db, sovereign, auth }, sessionId)).toBe('not-direct');
    expect(await endWithCore(db, sovereign, sessionId)).toBe('not-direct');
    expect(await coreSignOutUrl(db, sovereign, sessionId)).toBeDefined();
  });
});

describe('an account’s other forms', () => {
  it('take what the SDK reads from core as it is, with no cast', async () => {
    const { sovereign } = await world();
    const options: DirectAccountOptions = await sovereign.auth.directOptions();
    expect(passwordProblems('short', options.passwordPolicy)).toEqual([
      'be at least 8 characters long',
    ]);
  });

  const NEXT = `svp1.${'A'.repeat(42)}I`;
  const POLICY = { minLength: 8 } as never;
  const deriveTo = (value: string) => () => Promise.resolve({ signIn: value, secret: {} as never });
  const grace = { name: 'Grace', email: 'grace@example.com', password: 'correct horse battery' };

  it('make an account that signs in once its address is verified, with nothing said of who has one', async () => {
    const { browser, core } = await world();
    const page = browser();
    expect((await page.as(() => page.client.options())).signUp).toBe('open');
    const make = (email: string, extra: Record<string, unknown> = { agreedToTerms: true }) =>
      page.as(() => signUp(page.client, deriveTo(VALUE), { ...grace, email }, extra));
    expect((await make(grace.email, {})).outcome).toBe('refused');
    expect(core.linkToken('verify', grace.email)).toBeUndefined();
    expect(await make(grace.email)).toEqual({ outcome: 'waiting' });
    expect(await make(EMAIL)).toEqual({ outcome: 'waiting' });
    expect((await page.signIn(VALUE, grace.email)).outcome).toBe('unverified');
    await page.as(() => page.client.sendVerificationEmail({ email: grace.email }));
    const token = core.linkToken('verify', grace.email) ?? '';
    expect((await page.as(() => page.client.verifyEmail({ token }))).error).toBeUndefined();
    expect((await page.as(() => page.client.verifyEmail({ token }))).error?.code).toBe(
      'INVALID_TOKEN',
    );
    expect((await page.signIn(VALUE, grace.email)).outcome).toBe('signed-in');
  });

  it('say that an invitation is needed, and send the first account to core', async () => {
    const { browser, core } = await world();
    const page = browser();
    const make = () =>
      page.as(() => signUp(page.client, deriveTo(VALUE), grace, { agreedToTerms: true }));
    core.setSignUp('invite-only');
    expect(await make()).toMatchObject({
      outcome: 'refused',
      message: expect.stringContaining('invitation'),
    });
    core.setSignUp('on-core');
    expect(await make()).toEqual({ outcome: 'continue-on-core' });
  });

  it('set a new password from an emailed link, once', async () => {
    const { browser, core } = await world();
    const page = browser();
    const ask = (email: string) =>
      page.as(() => requestPasswordReset(page.client, { email, redirectTo: '/' }));
    expect(await ask(EMAIL)).toEqual(await ask('nobody@example.com'));
    const token = core.linkToken('reset', EMAIL) ?? '';
    const link = await page.as(() => page.client.resetLink({ token }));
    expect(link.data).toEqual({ email: EMAIL, hasKeys: false });
    const set = () =>
      page.as(() =>
        resetPassword(page.client, () => Promise.resolve(NEXT), {
          password: 'another horse',
          confirm: 'another horse',
          address: EMAIL,
          token,
          policy: POLICY,
        }),
      );
    expect(await set()).toEqual({ outcome: 'done' });
    expect(await set()).toEqual({ outcome: 'expired' });
    expect((await page.signIn(VALUE)).outcome).toBe('refused');
    expect((await page.signIn(NEXT)).outcome).toBe('signed-in');
  });

  it('change the password into a new session of the app’s, for the person signed in', async () => {
    const { browser } = await world();
    const page = browser();
    const change = (from: string) => {
      const values = [from, NEXT];
      return page.as(() =>
        changeDirectPassword(
          page.client,
          () => Promise.resolve({ signIn: values.shift() ?? '', secret: {} as never }),
          { current: 'a', next: 'b', address: EMAIL },
        ),
      );
    };
    expect(await change(VALUE)).toEqual({ outcome: 'sign-in-again' });
    await page.signIn();
    const before = (await page.session())?.session.id;
    expect(await change(WRONG)).toMatchObject({
      outcome: 'refused',
      message: 'Your current password is not right.',
    });
    expect((await change(VALUE)).outcome).toBe('changed');
    const after = (await page.session())?.session.id;
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });

  it('are refused to another site', async () => {
    const { browser, core } = await world();
    const page = browser();
    for (const route of ['sign-up', 'reset', 'verification', 'password', 'reset/confirm']) {
      const response = await page.go(`/api/auth/sv/direct/${route}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body: JSON.stringify({ email: EMAIL, token: 't', password: VALUE }),
      });
      expect(response.status).toBe(403);
    }
    expect(core.linkToken('reset', EMAIL)).toBeUndefined();
  });

  it('take the token out of the address as they read it', () => {
    const replaced: string[] = [];
    const at = (hash: string) =>
      vi.stubGlobal('window', {
        location: { hash, pathname: '/sign-in/link', search: '' },
        history: {
          state: null,
          replaceState: (_s: unknown, _t: string, to: string) => replaced.push(to),
        },
      });
    at('#reset=a%2Fb');
    expect(emailedLink()).toEqual({ kind: 'reset', token: 'a/b' });
    expect(replaced).toEqual(['/sign-in/link']);
    at('');
    expect(emailedLink()).toBeUndefined();
  });
});

describe('a passkey on the app’s own page', () => {
  const output = new Uint8Array(32).fill(5);
  /** A browser with one passkey, which signs whatever it is asked with. */
  const device = (id: string) => {
    const asked: { rpId?: string; extensions?: unknown }[] = [];
    const buffer = (text: string) => new TextEncoder().encode(text).buffer;
    vi.stubGlobal('navigator', {
      credentials: {
        get: ({
          publicKey,
        }: {
          publicKey: { challenge: Uint8Array; rpId: string; extensions?: unknown };
        }) => {
          asked.push(publicKey);
          const challenge = Buffer.from(publicKey.challenge).toString('base64url');
          return Promise.resolve({
            id,
            type: 'public-key',
            response: {
              clientDataJSON: buffer(JSON.stringify({ challenge })),
              authenticatorData: buffer('a'),
              signature: buffer('s'),
              userHandle: null,
            },
            getClientExtensionResults: () => ({ prf: { results: { first: output.buffer } } }),
          });
        },
      },
    });
    return asked;
  };
  const keys = (opened: string[]) => ({
    extension: () => Promise.resolve({ prf: {} } as never),
    output: () => output,
    accepted: (id: string) => {
      opened.push(id);
      return Promise.resolve();
    },
  });

  it('signs in and opens the keys with one touch, and sends no server what opens them', async () => {
    const { browser, core } = await world();
    core.setSignIn('u1', { signInValue: VALUE, passkey: 'phone' });
    const page = browser();
    const asked = device('phone');
    const opened: string[] = [];
    // The fake core refuses loudly to be sent an extension's result.
    const done = await page.as(() => signInWithDirectPasskey(page.client, keys(opened)));
    expect(done).toEqual({ outcome: 'signed-in' });
    expect(opened).toEqual(['phone']);
    expect(asked[0]?.rpId).toBe(new URL(core.url).hostname);
    expect((await page.session())?.user.email).toBe(EMAIL);
  });

  it('refuses one core does not know, and leaves the keys alone for that and for an operator', async () => {
    const { browser, core } = await world();
    const opened: string[] = [];
    const page = browser();
    device('another');
    const done = await page.as(() => signInWithDirectPasskey(page.client, keys(opened)));
    expect(done.outcome).toBe('refused');
    core.setSignIn('u1', { signInValue: VALUE, passkey: 'phone', continueOnCore: true });
    device('phone');
    expect(await page.as(() => signInWithDirectPasskey(page.client, keys(opened)))).toEqual({
      outcome: 'continue-on-core',
    });
    expect(opened).toEqual([]);
    expect(await page.session()).toBeNull();
  });

  it('says nothing went wrong when the person cancels', async () => {
    const { browser } = await world();
    const page = browser();
    vi.stubGlobal('navigator', { credentials: { get: () => Promise.reject(new Error('no')) } });
    expect(await page.as(() => signInWithDirectPasskey(page.client))).toEqual({
      outcome: 'cancelled',
    });
  });

  it('is offered only where the browser can use it', async () => {
    const at = (hostname: string, capabilities?: Record<string, boolean>) => {
      vi.stubGlobal('window', { location: { hostname } });
      vi.stubGlobal('PublicKeyCredential', {
        ...(capabilities && { getClientCapabilities: () => Promise.resolve(capabilities) }),
      });
      return passkeysWork('id.example.org');
    };
    expect(await at('id.example.org')).toBe(true);
    expect(await at('ledger.id.example.org')).toBe(true);
    expect(await at('ledger.example.org')).toBe(false);
    expect(await at('evil-id.example.org')).toBe(false);
    expect(await at('ledger.example.org', { relatedOrigins: false })).toBe(false);
    expect(await at('ledger.example.org', { relatedOrigins: true })).toBe(true);
  });
});
