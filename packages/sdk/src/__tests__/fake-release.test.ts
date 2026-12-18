import { memoryBackend, toBase64Url, type KeyStoreBackend } from '@sovereignfs/crypto/web';
import { describe, expect, it } from 'vitest';
import { createSovereign } from '../index';
import { appKeys, type MyKeys } from '../keys';
import { createFakeCore, type FakeCore } from '../testing';
import { checkedAgainstContract, clock, memoryStore, settingsFor } from './helpers';

const RETURN = 'https://notes.example/keys/return';
const SECRET = toBase64Url(new Uint8Array(32).fill(1));

/** An app's page for `sub`, released to by `core`: its address bar, its server's key secret, its storage. */
function page(core: FakeCore, sub: string, backend: KeyStoreBackend = memoryBackend()) {
  const bar = { hash: '', assigned: '' };
  const keys = appKeys({
    core: core.url,
    clientId: core.credentials.clientId,
    returnTo: RETURN,
    backend,
    fetch: async () => new Response(JSON.stringify({ sub, secret: SECRET }), { status: 200 }),
    location: {
      get hash() {
        return bar.hash;
      },
      pathname: '/lists',
      search: '',
      assign: (to: string | URL) => {
        bar.assigned = String(to);
      },
    },
    history: { replaceState: () => (bar.hash = '') },
  });
  /** Unlock: the browser goes to core, the person agrees, and core sends it back with the answer. */
  const unlock = async () => {
    await keys.unlock();
    bar.hash = new URL(await core.release(bar.assigned, sub)).hash;
    return keys.receive();
  };
  return { keys, bar, unlock };
}

function world() {
  const time = clock();
  const core = createFakeCore({ url: 'https://id.example', clientId: 'notes' });
  core.addPerson({ sub: 'ada', name: 'Ada Lovelace' });
  core.addPerson({ sub: 'grace', name: 'Grace Hopper' });
  const stored = memoryStore();
  stored.tokens.set('ada', core.signIn('ada'));
  stored.tokens.set('grace', core.signIn('grace'));
  const sv = createSovereign({
    ...settingsFor(core),
    tokenStore: stored.store,
    fetch: checkedAgainstContract(core.fetch),
    environment: time.environment,
  });
  return { core, sv };
}

describe('the fake core releases an app key as core does (core-app §5.7)', () => {
  it('makes the person’s keys on their first release, which the page opens with its key, and releases the same key again', async () => {
    const { core, sv } = world();
    await expect(sv.as({ sub: 'ada' }).keys.me()).rejects.toMatchObject({ status: 404 });
    const ada = page(core, 'ada');
    expect(await ada.unlock()).toEqual({ ok: true, returnPath: '/lists' });
    const opened = await ada.keys.open();
    expect(opened.state).toBe('open');
    if (opened.state !== 'open') return;
    // Served now, signed by the account key the answer named: the page opens its own key pairs with the released key.
    // A page gets them from its app's server as JSON, typed as the browser's `MyKeys`.
    const me = (await sv.as({ sub: 'ada' }).keys.me()) as MyKeys;
    expect((await ada.keys.identity(opened.key, me)).ok).toBe(true);
    // Another of Ada's devices gets the same key.
    const other = page(core, 'ada');
    expect((await other.unlock()).ok).toBe(true);
    const again = await other.keys.open();
    expect(again.state === 'open' && (await other.keys.identity(again.key, me)).ok).toBe(true);
    // Someone else checks Ada's public keys as signed by her account.
    const grace = page(core, 'grace');
    expect(
      (await grace.keys.checkPerson(await sv.as({ sub: 'grace' }).keys.person('ada'))).ok,
    ).toBe(true);
  });

  it('after resetKeys, makes new keys at the next release, which a page that knew the old ones refuses until trusted', async () => {
    const { core, sv } = world();
    const backend = memoryBackend();
    expect((await page(core, 'ada', backend).unlock()).ok).toBe(true);
    const grace = page(core, 'grace');
    const before = await sv.as({ sub: 'grace' }).keys.person('ada');
    expect((await grace.keys.checkPerson(before)).ok).toBe(true);

    core.resetKeys('ada');
    // The old keys are served until Ada is released to again.
    expect(await sv.as({ sub: 'grace' }).keys.person('ada')).toEqual(before);
    // Ada's page remembers her old account key, so the new release is refused as signed by another.
    expect(await page(core, 'ada', backend).unlock()).toEqual({ ok: false, reason: 'signature' });
    const after = await sv.as({ sub: 'grace' }).keys.person('ada');
    expect(after.accountSigningKey).not.toBe(before.accountSigningKey);
    expect(await grace.keys.checkPerson(after)).toEqual({ ok: false, reason: 'changed' });
    await grace.keys.trustChanged(after);
    expect((await grace.keys.checkPerson(after)).ok).toBe(true);
  });

  it('refuses a request core would refuse, and keys it did not make', async () => {
    const { core } = world();
    const ada = page(core, 'ada');
    await ada.keys.unlock();
    const asked = new URL(ada.bar.assigned);
    const wrong = (name: string, value: string) => {
      const changed = new URL(asked);
      changed.searchParams.set(name, value);
      return changed.toString();
    };
    await expect(core.release(wrong('client_id', 'other'), 'ada')).rejects.toThrow(/client_id/);
    await expect(core.release(wrong('state', 'x'), 'ada')).rejects.toThrow(/state/);
    await expect(core.release(wrong('request', 'x'), 'ada')).rejects.toThrow(/request key/);
    await expect(core.release(wrong('return_to', ''), 'ada')).rejects.toThrow(/return_to/);
    await expect(
      core.release(asked.toString().replace('/keys/release', '/keys/other'), 'ada'),
    ).rejects.toThrow(/wrong address/);
    core.addPerson({ sub: 'linus', active: false });
    await expect(core.release(asked.toString(), 'linus')).rejects.toThrow(/deactivated/);
    const KEY = Buffer.alloc(32, 1).toString('base64url');
    const WRAP = { suite: 1 as const, nonce: 'n', ciphertext: 'c' };
    core.setKeys('grace', {
      receivingKey: KEY,
      signingKey: KEY,
      signature: 'A'.repeat(86),
      accountSigningKey: KEY,
      wrapped: { receive: WRAP, sign: WRAP },
    });
    await expect(core.release(asked.toString(), 'grace')).rejects.toThrow(/setKeys/);
  });
});
