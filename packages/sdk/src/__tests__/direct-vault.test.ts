import {
  addPasskeyWayIn,
  derivePassword,
  importWrappingKey,
  keptAccountKey,
  KeyStore,
  memoryBackend,
  openAppKey,
  unlockWithPassword,
  type AppKeyActions,
  type KeyStoreBackend,
} from '@sovereignfs/crypto/web';
import { describe, expect, it } from 'vitest';
import { createSovereign } from '../index';
import { appKeys, type MyKeys } from '../keys';
import { directVault } from '../local-vault';
import { SIGNER } from '../page-store';
import { createFakeCore, memorySessionStore } from '../testing';
import { checkedAgainstContract, clock, memoryStore } from './helpers';

// The app's page opening the person's key after a direct sign-in (sdk §9.10, core-app §5.7), against the fake core. The app's server is
// the two routes it has in life (`@sovereignfs/auth/core`), written out here.
const EMAIL = 'ada@sovereign.local';
const INSTANCE = new Uint8Array(32).fill(7);
const PATH = '/api/auth/sv/direct/vault';
const SECRET_PATH = '/api/auth/sv/key-secret';
const derive = (password: string) =>
  derivePassword({ password, address: EMAIL, instanceId: INSTANCE });

async function world() {
  const time = clock();
  const core = createFakeCore({ now: time.environment.now });
  core.addPerson({ sub: 'u1', name: 'Ada', email: EMAIL });
  const made = await derive('correct horse');
  core.setSignIn('u1', { signInValue: made.signIn });
  const sv = createSovereign({
    appUrl: 'https://ledger.sovereign.local',
    coreUrl: core.url,
    ...core.credentials,
    scopes: ['openid', 'email', 'offline_access', 'keys'],
    sessionStore: memorySessionStore(time.environment.now),
    tokenStore: memoryStore().store,
    fetch: checkedAgainstContract(core.fetch),
    environment: time.environment,
  });
  const sent: string[] = [];
  /** The passkeys' ways in, which only core's own pages make. */
  const passkeys: { way: 'passkey'; id: string; record: string; prfSalt: string }[] = [];
  /** A browser with the app's page open, signed in: its session's secret and what it keeps. */
  async function browser(backend: KeyStoreBackend = memoryBackend(), as = made) {
    await sv.auth.directSignIn({ email: EMAIL, signInValue: as.signIn });
    const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
    const http = (async (address: string, init?: RequestInit) => {
      if (address === SECRET_PATH) return Response.json({ sub: 'u1', secret });
      if (address !== PATH) throw new Error(address);
      const { vault } = sv.as({ sub: 'u1' }).keys;
      try {
        if (!init?.body) {
          const read = await vault.read();
          return Response.json({ ...read, waysIn: [...read.waysIn, ...passkeys] });
        }
        sent.push(String(init.body));
        const { op, ...body } = JSON.parse(String(init.body)) as { op: string };
        const run = {
          'set-up': vault.setUp,
          'keep-kit': vault.keepKit,
          'put-app': vault.putApp,
          'replace-password': vault.replacePassword,
        }[op];
        if (!run) throw new Error(op);
        return Response.json(await run(body as never));
      } catch (error) {
        return new Response(null, { status: (error as { status?: number }).status ?? 503 });
      }
    }) as unknown as typeof fetch;
    const { clientId } = core.credentials;
    const vault = directVault({ clientId, backend, fetch: http });
    const keys = appKeys({
      core: core.url,
      clientId,
      returnTo: 'https://ledger.sovereign.local/keys',
      secretPath: SECRET_PATH,
      backend,
      fetch: http,
    });
    return { vault, keys, backend };
  }
  return { time, core, sv, sent, made, browser, passkeys };
}

const IV = new Uint8Array(12);
const encrypt = async (key: CryptoKey) =>
  new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: IV }, key, new TextEncoder().encode('book')),
  );

describe('opening the person’s key on the app’s page', () => {
  it('makes the keys the first time, and opens the same one in another browser', async () => {
    const { browser, made, sv } = await world();
    const first = await browser();
    expect((await first.vault.afterSignIn(made.secret)).state).toBe('open');
    const opened = await first.keys.open();
    if (opened.state !== 'open') throw new Error('locked');
    const book = await encrypt(opened.key);

    const second = await browser();
    expect((await second.vault.afterSignIn(made.secret)).state).toBe('open');
    const again = await second.keys.open();
    if (again.state !== 'open') throw new Error('locked');
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: IV }, again.key, book);
    expect(new TextDecoder().decode(text)).toBe('book');
    // The person's own pairs verify as they do after a release (sdk §9.4).
    const me = (await sv.as({ sub: 'u1' }).keys.me()) as MyKeys;
    expect((await second.keys.identity(again.key, me)).ok).toBe(true);
  });

  it('opens what core’s own pages made, and core’s pages open what it made', async () => {
    for (const madeBy of ['core', 'app'] as const) {
      const { browser, made, sv, core } = await world();
      const page = await browser();
      /** Core's key release page, with the routines it uses (`releaseToApp`), on the same vault. */
      const onCore = async () => {
        const { vault } = sv.as({ sub: 'u1' }).keys;
        const ok = { ok: true as const, value: undefined };
        const no = async () => ({ ok: false as const, error: 'not used' });
        const secret = Buffer.alloc(32, 1).toString('base64url');
        const actions: AppKeyActions = {
          read: async () => {
            const { account, ...rest } = await vault.read();
            return { ok: true, value: { ...rest, ...(account ? { account } : {}) } };
          },
          setUp: async (account, [password]) => {
            const { id, record } = password as { id: string; record: string };
            await vault.setUp({ account: { ...account, suite: 1 }, password: { id, record } });
            return ok;
          },
          putWayIn: no,
          removeWayIn: no,
          sessionSecret: async () => ({ ok: true, value: secret }),
          readApp: async (clientId) => {
            const { app } = await vault.read();
            return { ok: true, value: app ? { clientId, ...app } : undefined };
          },
          putApp: async ({ appKey, identity, signature }) => {
            await vault.putApp({ appKey, identity, signature });
            return ok;
          },
        };
        const store = new KeyStore(memoryBackend());
        await unlockWithPassword(made.secret, actions, store);
        const accountKey = (await keptAccountKey(actions, store)) as Uint8Array;
        const { account } = await vault.read();
        const bytes = await openAppKey(
          accountKey,
          'u1',
          account?.signingPrivate ?? '',
          core.credentials.clientId,
          actions,
        );
        return encrypt(await importWrappingKey(bytes as Uint8Array));
      };
      const inPage = async () => {
        expect((await page.vault.afterSignIn(made.secret)).state).toBe('open');
        const opened = await page.keys.open();
        if (opened.state !== 'open') throw new Error('locked');
        return encrypt(opened.key);
      };
      const first = madeBy === 'core' ? await onCore() : await inPage();
      const second = madeBy === 'core' ? await inPage() : await onCore();
      expect(second).toEqual(first);
    }
  });

  it('asks for the kit until it is kept, and gives core its record only', async () => {
    const { browser, made, sent } = await world();
    const first = await (await browser()).vault.afterSignIn(made.secret);
    if (first.state !== 'open' || !first.kit) throw new Error('no kit');
    const second = await (await browser()).vault.afterSignIn(made.secret);
    if (second.state !== 'open' || !second.kit) throw new Error('no kit');
    expect(second.kit.text).not.toBe(first.kit.text);
    expect(await second.kit.keep()).toBe(true);
    expect(sent.join()).not.toContain(second.kit.text);
    // The one shown before it was kept is not kept after it.
    expect(await first.kit.keep()).toBe(false);
    expect(await (await browser()).vault.afterSignIn(made.secret)).toEqual({ state: 'open' });
  });

  it('keeps the app key and the signing key it remembers, and never the account key', async () => {
    const { browser, made } = await world();
    const kept = new Map<string, unknown>();
    const backend: KeyStoreBackend = {
      get: async (key) => kept.get(key),
      set: async (key, value) => void kept.set(key, value),
      delete: async (key) => void kept.delete(key),
    };
    await (await browser(backend)).vault.afterSignIn(made.secret);
    expect([...kept.keys()].sort()).toEqual(['account', 'device', 'signer:u1']);
    // Opened as `appKeys` opens it, what is kept is the app key: it is what wraps the person's pairs for this app (tested above).
  });

  it('stays locked with another password, and after five minutes', async () => {
    const { browser, made, time } = await world();
    await (await browser()).vault.afterSignIn(made.secret);
    const page = await browser();
    const other = await derive('another password');
    expect(await page.vault.afterSignIn(other.secret)).toEqual({ state: 'locked' });
    time.advance(5 * 60_000);
    expect(await page.vault.afterSignIn(made.secret)).toEqual({ state: 'locked' });
    expect((await page.keys.open()).state).toBe('locked');
  });

  it('opens with the kit after a reset, and with the new password from then on', async () => {
    const { browser, made, sv, core, sent } = await world();
    const page = await browser();
    const first = await page.vault.afterSignIn(made.secret);
    if (first.state !== 'open' || !first.kit) throw new Error('no kit');
    const opened = await page.keys.open();
    if (opened.state !== 'open') throw new Error('locked');
    const book = await encrypt(opened.key);
    await first.kit.keep();

    const next = await derive('another horse');
    await sv.auth.directSendLink('reset', EMAIL);
    const token = core.linkToken('reset', EMAIL) ?? '';
    expect(await sv.auth.directResetLink(token)).toEqual({ email: EMAIL, hasKeys: true });
    await sv.auth.directReset({ token, signInValue: next.signIn });

    const after = await browser(memoryBackend(), next);
    expect((await after.vault.afterSignIn(next.secret)).state).toBe('needs-kit');
    expect((await after.vault.openWithKit('nonsense', next.secret)).state).toBe('mistyped');
    expect((await after.vault.openWithKit(first.kit.text, next.secret)).state).toBe('open');
    const again = await after.keys.open();
    if (again.state !== 'open') throw new Error('locked');
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: IV }, again.key, book);
    expect(new TextDecoder().decode(text)).toBe('book');
    expect(sent.join()).not.toContain(first.kit.text);

    const later = await browser(memoryBackend(), next);
    expect((await later.vault.afterSignIn(next.secret)).state).toBe('open');
  });

  it('opens with the touch that signed in, for a passkey given its way in on core’s page', async () => {
    const { browser, made, sv, passkeys } = await world();
    const first = await browser();
    await first.vault.afterSignIn(made.secret);
    const output = new Uint8Array(32).fill(3);
    // As core's Security page does it, with the keys open there.
    const store = new KeyStore(memoryBackend());
    const secret = Buffer.alloc(32, 1).toString('base64url');
    const actions = {
      read: async () => ({
        ok: true as const,
        value: { ...(await sv.as({ sub: 'u1' }).keys.vault.read()), kit: undefined },
      }),
      putWayIn: (way: unknown) => {
        passkeys.push(way as (typeof passkeys)[number]);
        return Promise.resolve({ ok: true as const, value: undefined });
      },
      removeWayIn: () => Promise.resolve({ ok: true as const, value: true }),
      sessionSecret: () => Promise.resolve({ ok: true as const, value: secret }),
    } as unknown as AppKeyActions;
    expect(await unlockWithPassword(made.secret, actions, store)).toBe('unlocked');
    expect(await addPasskeyWayIn('phone', output, actions, store)).toBe(true);
    expect(passkeys).toHaveLength(1);

    const page = await browser(memoryBackend());
    const heard: string[] = [];
    const keys = page.vault.passkeys(
      () => Promise.resolve(INSTANCE),
      (result) => heard.push(result.state),
    );
    const asked = (await keys.extension()) as { prf: { eval: { first: Uint8Array } } };
    expect(asked.prf.eval.first).toHaveLength(32);
    expect(keys.output({ prf: { results: { first: output.buffer } } })).toEqual(output);
    expect(keys.output({ prf: { enabled: true } })).toBeUndefined();
    await keys.accepted('another', output);
    await keys.accepted('phone', new Uint8Array(32));
    expect((await page.keys.open()).state).not.toBe('open');
    await keys.accepted('phone', output);
    expect(heard).toEqual(['locked', 'locked', 'open']);
    expect((await page.keys.open()).state).toBe('open');
  });

  it('makes the new password’s way in for a change, and none without the current one', async () => {
    const { browser, made, sv } = await world();
    const next = await derive('another horse');
    const page = await browser();
    expect(await page.vault.wayInFor(made.secret, next.secret)).toBe('none');
    await page.vault.afterSignIn(made.secret);
    expect(await page.vault.wayInFor(next.secret, next.secret)).toBeUndefined();
    const wayIn = await page.vault.wayInFor(made.secret, next.secret);
    if (!wayIn || wayIn === 'none') throw new Error('no way in');
    const signedIn = await sv.auth.directSignIn({ email: EMAIL, signInValue: made.signIn });
    if (signedIn.outcome !== 'signed-in') throw new Error(signedIn.outcome);
    const change = { sid: signedIn.sid, signInValue: made.signIn, newSignInValue: next.signIn };
    expect((await sv.auth.directChangePassword(change)).outcome).toBe('continue-on-core');
    expect((await sv.auth.directChangePassword({ ...change, wayIn })).outcome).toBe('signed-in');
    const after = await browser(memoryBackend(), next);
    expect((await after.vault.afterSignIn(next.secret)).state).toBe('open');
  });

  it('refuses an account whose signing key is not the one it remembers', async () => {
    const { browser, made } = await world();
    const backend = memoryBackend();
    await backend.set(SIGNER('u1'), Buffer.alloc(32, 9).toString('base64url'));
    const page = await browser(backend);
    expect(await page.vault.afterSignIn(made.secret)).toEqual({ state: 'changed' });
    expect((await page.keys.open()).state).toBe('locked');
  });
});
