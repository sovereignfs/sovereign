/**
 * The releasing page over a vault in memory, for a host that gives each app another id for a person (`knownAs`), and for one that does
 * not, as core: what an app is given opens as its page opens it, and two apps are given nothing in common about a person.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  derivePassword,
  fromBase64Url,
  generateReceivingKey,
  importWrappingKey,
  KeyStore,
  mayRelease,
  memoryBackend,
  newReleaseState,
  openAppIdentity,
  openRelease,
  publicKeyBytes,
  publicKeyFrom,
  readReleaseRequest,
  releaseToApp,
  toBase64Url,
  accountPages,
  unlockWithPassword,
  verifyAppKeys,
  type AppIdentity,
  type ReleaseActions,
  type StoredAppKeys,
  type WebKey,
} from '../index.js';

const RETURN = 'https://notes.example/keys';
const SUB = 'account-1';
let secret: WebKey;

beforeAll(async () => {
  ({ secret } = await derivePassword({
    password: 'pw',
    address: 'ada@example.com',
    instanceId: new Uint8Array(32).fill(5),
    derivation: { version: 9, memoryBytes: 64 * 1024, passes: 1 },
  }));
});

function memoryVault() {
  let account: Parameters<ReleaseActions['setUp']>[0] | undefined;
  let kitConfirmed = false;
  const ways = new Map<string, { way: string; id: string; record: string }>();
  const apps = new Map<string, StoredAppKeys>();
  const done = { ok: true as const, value: undefined };
  const actions: ReleaseActions = {
    read: async () => ({
      ok: true,
      value: {
        sub: SUB,
        ...(account ? { account: { ...account, kitConfirmed } } : {}),
        waysIn: [...ways.values()],
      },
    }),
    setUp: async (made, waysIn) => {
      account = made;
      for (const way of waysIn) ways.set(`${way.way}:${way.id}`, way);
      return done;
    },
    putWayIn: async (way) => {
      ways.set(`${way.way}:${way.id}`, way);
      return done;
    },
    removeWayIn: async (way, id) => ({ ok: true, value: ways.delete(`${way}:${id}`) }),
    sessionSecret: async () => ({ ok: true, value: toBase64Url(new Uint8Array(32).fill(1)) }),
    readApp: async (clientId) => ({ ok: true, value: apps.get(clientId) }),
    putApp: async (app) => {
      if (apps.has(app.clientId)) return { ok: false, error: 'exists' };
      apps.set(app.clientId, app);
      return done;
    },
    confirmKit: async (record) => {
      ways.set('kit:', { way: 'kit', id: '', record });
      kitConfirmed = true;
      return done;
    },
  };
  return { actions, apps, account: () => account };
}

async function unlocked() {
  const vault = memoryVault();
  const store = new KeyStore(memoryBackend());
  await unlockWithPassword(secret, vault.actions, store);
  return { ...vault, store };
}

async function ask(clientId: string, knownAs?: string) {
  const pair = await generateReceivingKey();
  const target = {
    clientId,
    returnTo: RETURN,
    request: toBase64Url(await publicKeyBytes(pair.publicKey)),
    state: newReleaseState(),
    ...(knownAs === undefined ? {} : { knownAs }),
  };
  return { pair, target };
}

/** The app's page: opens the answer as `@sovereignfs/sdk/keys` does, for the `sub` of the app's own session. */
function open(url: string, asked: Awaited<ReturnType<typeof ask>>, sub: string, known?: string) {
  const fragment = new URLSearchParams(new URL(url).hash.slice(1));
  return openRelease({
    answer: { key: fragment.get('sv_key') ?? '', sig: fragment.get('sv_sig') ?? '' },
    target: asked.target,
    recipient: asked.pair,
    sub,
    signingPublic: known,
  });
}

async function release(
  world: Awaited<ReturnType<typeof unlocked>>,
  clientId: string,
  knownAs?: string,
) {
  const asked = await ask(clientId, knownAs);
  const released = await releaseToApp(asked.target, world.actions, world.store);
  if (typeof released !== 'object') throw new Error(released);
  return { asked, url: released.url };
}

describe('releasing to an app that knows the person by an id of its own', () => {
  it('gives the app its key, for that id and no other, the same each time', async () => {
    const world = await unlocked();
    const first = await release(world, 'notes', 'n-77');
    const got = await open(first.url, first.asked, 'n-77');
    await expect(open(first.url, first.asked, SUB)).rejects.toMatchObject({
      reason: 'other-person',
    });
    const second = await release(world, 'notes', 'n-77');
    expect(await open(second.url, second.asked, 'n-77', got.signingPublic)).toEqual(got);
  });

  it('tells two apps nothing they could both have: not the id, not a key', async () => {
    const world = await unlocked();
    const seen: string[][] = [];
    for (const [app, id] of [
      ['notes', 'n-77'],
      ['mail', 'm-12'],
    ] as const) {
      const { asked, url } = await release(world, app, id);
      const { appKey, signingPublic } = await open(url, asked, id);
      const stored = world.apps.get(app) as StoredAppKeys;
      const identity = JSON.parse(stored.identity) as AppIdentity;
      seen.push([
        toBase64Url(appKey),
        signingPublic,
        identity.receive.publicKey,
        identity.sign.publicKey,
        stored.signature,
      ]);
      // Neither the account's id nor its own signing key is in what an app is given.
      expect([id, signingPublic]).not.toContain(SUB);
      expect(signingPublic).not.toBe(world.account()?.signingPublic);
    }
    const [notes = [], mail = []] = seen;
    expect(notes.filter((each) => mail.includes(each))).toEqual([]);
  });

  it('signs the app’s public keys with the key that app knows, and they open for the app’s id', async () => {
    const world = await unlocked();
    const { asked, url } = await release(world, 'notes', 'n-77');
    const { appKey, signingPublic } = await open(url, asked, 'n-77');
    const stored = world.apps.get('notes') as StoredAppKeys;
    const identity = JSON.parse(stored.identity) as AppIdentity;
    const keys = {
      receive: publicKeyFrom(identity.receive.publicKey),
      sign: publicKeyFrom(identity.sign.publicKey),
    };
    const signer = publicKeyFrom(signingPublic);
    expect(await verifyAppKeys(signer, 'n-77', 'notes', keys, stored.signature)).toBe(true);
    expect(await verifyAppKeys(signer, SUB, 'notes', keys, stored.signature)).toBe(false);
    const opened = await openAppIdentity(
      await importWrappingKey(appKey),
      identity,
      'n-77',
      'notes',
    );
    expect(opened.sign.publicKey).toEqual(keys.sign);
  });

  it('refuses one app’s stored signing key in the place of another’s', async () => {
    const world = await unlocked();
    await release(world, 'notes', 'n-77');
    await release(world, 'mail', 'n-77');
    const notes = world.apps.get('notes') as StoredAppKeys;
    const mail = world.apps.get('mail') as StoredAppKeys;
    world.apps.set('mail', { ...mail, signer: notes.signer });
    const asked = await ask('mail', 'n-77');
    expect(await releaseToApp(asked.target, world.actions, world.store)).toBe('failed');
  });

  it('never falls back to the account’s own signing key, nor from it to an app’s', async () => {
    const world = await unlocked();
    await release(world, 'notes');
    const own = await ask('notes', 'n-77');
    expect(await releaseToApp(own.target, world.actions, world.store)).toBe('failed');
    await release(world, 'mail', 'm-12');
    const shared = await ask('mail');
    expect(await releaseToApp(shared.target, world.actions, world.store)).toBe('failed');
  });

  it('does not, either, where an app’s id is by chance the account’s: only the signing key tells them apart', async () => {
    const world = await unlocked();
    await release(world, 'notes');
    const own = await ask('notes', SUB);
    expect(await releaseToApp(own.target, world.actions, world.store)).toBe('failed');
    const { asked, url } = await release(world, 'mail', SUB);
    expect((await open(url, asked, SUB)).signingPublic).not.toBe(world.account()?.signingPublic);
    const shared = await ask('mail');
    expect(await releaseToApp(shared.target, world.actions, world.store)).toBe('failed');
  });

  it('is as before for a host that gives every app the account’s own id', async () => {
    const world = await unlocked();
    const { asked, url } = await release(world, 'notes');
    expect((await open(url, asked, SUB)).signingPublic).toBe(world.account()?.signingPublic);
    expect(world.apps.get('notes')).not.toHaveProperty('signer');
  });
});

describe('what an address may ask for', () => {
  const query = async () => {
    const { target } = await ask('notes');
    return {
      client_id: 'notes',
      return_to: RETURN,
      request: target.request,
      state: target.state,
    };
  };

  it('is an app, an address, a key and a state, and never who the person is', async () => {
    const good = await query();
    const read = readReleaseRequest({ ...good, knownAs: 'somebody', known_as: 'somebody' });
    expect(read).toEqual({
      clientId: 'notes',
      returnTo: RETURN,
      request: good.request,
      state: good.state,
    });
    for (const name of ['client_id', 'return_to', 'request', 'state'])
      expect(readReleaseRequest({ ...good, [name]: 'x'.repeat(3000) })).toBeUndefined();
    expect(readReleaseRequest({ ...good, client_id: ['notes', 'mail'] })).toBeUndefined();
  });

  it('is answered only at the address the app is registered with, while it is on', async () => {
    const asked = readReleaseRequest(await query());
    if (!asked) throw new Error('expected a request');
    expect(mayRelease(asked, { enabled: true, keyReturnUri: RETURN })).toBe(true);
    expect(mayRelease(asked, { enabled: false, keyReturnUri: RETURN })).toBe(false);
    expect(mayRelease(asked, { enabled: true, keyReturnUri: `${RETURN}/` })).toBe(false);
    expect(mayRelease(asked, { enabled: true })).toBe(false);
  });
});

describe('an account’s pages', () => {
  const instanceId = async () => new Uint8Array(32).fill(5);

  it('open at a password, wait for the kit, release, and forget at signing out', async () => {
    const vault = memoryVault();
    const store = new KeyStore(memoryBackend());
    const pages = accountPages({ actions: vault.actions, store: () => store, instanceId });
    expect(await pages.isUnlocked()).toBe(false);
    expect(await pages.afterPasswordAccepted(secret)).toBe('set-up');
    expect(await pages.isKitDue()).toBe(true);
    expect(await pages.kitKept(new Uint8Array(32).fill(3))).toBe(true);
    expect(await pages.isKitDue()).toBe(false);
    const asked = await ask('notes', 'n-77');
    const released = await pages.releaseKey(asked.target);
    if (typeof released !== 'object') throw new Error(released);
    expect((await open(released.url, asked, 'n-77')).appKey).toHaveLength(32);
    await pages.forgetKeys();
    expect(await pages.isUnlocked()).toBe(false);
    expect(await pages.releaseKey(asked.target)).toBe('locked');
  });

  it('stop nothing when the server cannot be asked', async () => {
    const vault = memoryVault();
    const down = () => Promise.reject(new Error('down'));
    const pages = accountPages({
      actions: { ...vault.actions, read: down, sessionSecret: down },
      store: () => new KeyStore(memoryBackend()),
      instanceId,
    });
    expect(await pages.afterPasswordAccepted(secret)).toBeUndefined();
    expect(await pages.isUnlocked()).toBe(false);
    expect(await pages.isKitPending()).toBe(false);
    expect(await pages.releaseKey((await ask('notes')).target)).toBe('failed');
  });

  it('hold a public key of 32 bytes for each app', async () => {
    const world = await unlocked();
    await release(world, 'notes', 'n-77');
    const signer = JSON.parse(world.apps.get('notes')?.signer ?? '{}') as { publicKey: string };
    expect(fromBase64Url(signer.publicKey)).toHaveLength(32);
  });
});
