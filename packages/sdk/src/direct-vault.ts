/**
 * `directVault()` — opening a person's key for the app on the app's own sign-in page (sdk §9.10, core-app §5.7), in the
 * `@sovereignfs/sdk/local-vault` entry, since it needs the password derivation as `localVault` does. Browser only.
 *
 * A direct sign-in leaves the page with the password's secret, so nothing has to be released by core: the page opens the account key,
 * opens the app's own key with it (made the first time), keeps **that** where `appKeys()` finds it, and overwrites the account key. The
 * account key is held in memory only while `afterSignIn` runs; it is never kept and never sent to the app's server, and neither is the secret.
 */
import {
  accountWrapData,
  formatKit,
  fromBase64Url,
  indexedDbBackend,
  keptAccountKey,
  kitKey,
  KeyStore,
  memoryBackend,
  newKey,
  openAccountSigningKey,
  openAppKey,
  importWrappingKey,
  publicKeyFrom,
  toBase64Url,
  unlockWithPassword,
  wrapSecret,
  type AppKeyActions,
  type KeyStoreBackend,
  type WebKey,
} from '@sovereignfs/crypto/web';
import { APP_KEYS_DATABASE, SIGNER } from './page-store.js';

export type DirectVaultOptions = {
  /** The app's client id at core. */
  clientId: string;
  /** Where the app's server passes the vault calls on. `/api/auth/sv/direct/vault` unless changed. */
  path?: string;
  /** Where the app's server answers with the session's key secret, as given to `appKeys`. `/api/auth/sv/key-secret` unless changed. */
  secretPath?: string;
  /** For tests: where `appKeys` keeps things, and the network. */
  backend?: KeyStoreBackend;
  fetch?: typeof fetch;
};

/** A recovery kit the person has still to keep (core-app §5.3): show `text`, and call `keep` once they say they kept it. */
export type KitToKeep = {
  readonly text: string;
  /** False when core did not take it, such as five minutes after signing in: it is asked for at the next sign-in. */
  keep(): Promise<boolean>;
};

export type DirectlyOpened =
  | { readonly state: 'open'; readonly kit?: KitToKeep }
  /** This password does not open the keys (a reset: the recovery kit will, on core's page), or core did not answer. */
  | { readonly state: 'locked' }
  /** The account's signing key is not the one this browser remembers for the person (sdk §9.4). */
  | { readonly state: 'changed' };

type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };
type VaultAnswer = {
  sub: string;
  account: {
    suite: number;
    unlockSalt: string;
    signingPublic: string;
    signingPrivate: string;
    kitConfirmed: boolean;
  } | null;
  waysIn: { way: string; id: string; record: string }[];
  app: { appKey: string; identity: string; signature: string } | null;
};

export function directVault(options: DirectVaultOptions) {
  const backend = options.backend ?? indexedDbBackend(APP_KEYS_DATABASE);
  const http = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const path = options.path ?? '/api/auth/sv/direct/vault';

  async function call<T>(body?: unknown): Promise<Result<T>> {
    try {
      const response = await http(path, {
        credentials: 'same-origin',
        cache: 'no-store',
        ...(body === undefined
          ? {}
          : {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            }),
      });
      if (!response.ok) return { ok: false, error: `The vault answered ${response.status}.` };
      return { ok: true, value: (await response.json()) as T };
    } catch {
      return { ok: false, error: 'The vault did not answer.' };
    }
  }
  const change = async (body: unknown): Promise<Result> => {
    const answer = await call(body);
    return answer.ok ? { ok: true, value: undefined } : answer;
  };
  const refused = () => Promise.resolve({ ok: false as const, error: 'Not from an app’s page.' });

  async function sessionSecret(): Promise<{ sub: string; secret: Uint8Array } | undefined> {
    try {
      const response = await http(options.secretPath ?? '/api/auth/sv/key-secret', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) return undefined;
      const body = (await response.json()) as { sub?: unknown; secret?: unknown };
      const secret = typeof body.secret === 'string' ? fromBase64Url(body.secret) : undefined;
      return typeof body.sub === 'string' && secret?.length === 32
        ? { sub: body.sub, secret }
        : undefined;
    } catch {
      return undefined;
    }
  }

  return {
    /**
     * After the server accepted a direct sign-in: opens the person's key for this app and keeps it for the session, making their keys
     * the first time. `secret` is what `signInWithPassword` gave. Call it at once: core answers for five minutes.
     */
    async afterSignIn(secret: WebKey): Promise<DirectlyOpened> {
      const session = await sessionSecret();
      if (!session) return { state: 'locked' };

      // The shared routine keeps the account key in a store: here one in memory, under a secret of this call's alone.
      const once = toBase64Url(newKey());
      const memory = new KeyStore(memoryBackend());
      const actions: AppKeyActions = {
        async read() {
          const found = await call<VaultAnswer>();
          if (!found.ok) return found;
          const { sub, account, waysIn } = found.value;
          return { ok: true, value: { sub, waysIn, ...(account ? { account } : {}) } };
        },
        setUp: (account, [password]) =>
          change({
            op: 'set-up',
            account,
            password: { id: password?.id, record: password?.record },
          }),
        putWayIn: refused,
        removeWayIn: refused,
        sessionSecret: () => Promise.resolve({ ok: true, value: once }),
        async readApp(clientId) {
          const found = await call<VaultAnswer>();
          if (!found.ok) return found;
          return {
            ok: true,
            value: found.value.app ? { clientId, ...found.value.app } : undefined,
          };
        },
        putApp: ({ appKey, identity, signature }) =>
          change({ op: 'put-app', appKey, identity, signature }),
      };

      let accountKey: Uint8Array | undefined;
      let appKey: Uint8Array | undefined;
      try {
        if ((await unlockWithPassword(secret, actions, memory)) === 'locked')
          return { state: 'locked' };
        const read = await actions.read();
        accountKey = await keptAccountKey(actions, memory);
        // Whose keys they are is said by core and by the app's own session: both must name one person.
        if (!read.ok || !read.value.account || !accountKey || read.value.sub !== session.sub)
          return { state: 'locked' };
        const { sub, account } = read.value;
        if (!(await isOurs(accountKey, account, sub))) return { state: 'changed' };
        const remembered = await backend.get(SIGNER(sub));
        if (remembered !== undefined && remembered !== account.signingPublic)
          return { state: 'changed' };

        appKey = await openAppKey(
          accountKey,
          sub,
          account.signingPrivate,
          options.clientId,
          actions,
        );
        if (!appKey) return { state: 'locked' };
        if (remembered === undefined) await backend.set(SIGNER(sub), account.signingPublic);
        await new KeyStore(backend).keep(appKey, session.secret);
        if (account.kitConfirmed) return { state: 'open' };
        return { state: 'open', kit: await newKit(accountKey, sub) };
      } catch {
        return { state: 'locked' };
      } finally {
        accountKey?.fill(0);
        appKey?.fill(0);
        await memory.forget();
      }
    },
  };

  /** The kit's way in is made now, while the account key is here, so nothing has to keep the account key while the person reads it. */
  async function newKit(accountKey: Uint8Array, sub: string): Promise<KitToKeep> {
    const kit = newKey();
    try {
      const record = JSON.stringify(
        await wrapSecret(await kitKey(kit), accountKey, accountWrapData(sub, 'kit')),
      );
      return {
        text: await formatKit(kit),
        keep: async () => (await change({ op: 'keep-kit', record })).ok,
      };
    } finally {
      kit.fill(0);
    }
  }
}

/** Whether the public signing key core names is the pair of the private one the account key opens: core could name another. */
async function isOurs(
  accountKey: Uint8Array,
  account: { signingPublic: string; signingPrivate: string },
  sub: string,
): Promise<boolean> {
  const signing = await openAccountSigningKey(
    await importWrappingKey(accountKey),
    JSON.parse(account.signingPrivate),
    sub,
  );
  const probe = crypto.getRandomValues(new Uint8Array(32));
  const publicKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(publicKeyFrom(account.signingPublic)),
    'Ed25519',
    false,
    ['verify'],
  );
  const signature = await crypto.subtle.sign('Ed25519', signing, probe);
  return crypto.subtle.verify('Ed25519', publicKey, signature, probe);
}

export type DirectVault = ReturnType<typeof directVault>;
