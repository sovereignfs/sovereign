/**
 * `@sovereignfs/sdk/keys` — the app key in an app's pages (sdk §9.2, RFC 0005 §4 steps 1 and 5, §5). Browser only: the one entry of the
 * SDK a page imports. The root stays server-only.
 *
 * - `open()` gives the app key while this browser holds it for the app's session, or says it is locked.
 * - `unlock()` sends the person to core's key release; core sends them back to the app's key return address.
 * - `receive()`, on the page at that address, takes core's answer from the fragment (removed from the address before anything else),
 *   opens it with the private key made for the request, checks it, and keeps the app key until the app's session ends.
 *
 * - `encryptContent`, `decryptContent`, `encryptBytes` and `decryptBytes`, with `importDocumentKey`, are a document and its name and
 *   type, encrypted with its document key in RFC 0005 §1.3's format.
 * - An app that runs with no core gets its key from `localVault()` in `@sovereignfs/sdk/local-vault` (sdk §9.5), an entry of its own so
 *   that this one never loads the password derivation.
 *
 * The app key is kept as core keeps the account key: wrapped by a device key and by the app session's own secret, which the app's
 * server holds (`/auth/key-secret`) and deletes with the session. Nothing of a release is in any request to a server.
 */
import {
  fromBase64Url,
  newKey,
  openAppIdentity,
  openDocumentKey,
  publicKeyFrom,
  shareDocumentKey,
  verifyAppKeys,
  type OpenedIdentity,
  type SharedKeyRecord,
  type WrapRecord,
  importWrappingKey,
  indexedDbBackend,
  KeyStore,
  newReleaseState,
  openRelease,
  publicKeyBytes,
  ReleaseError,
  toBase64Url,
  type KeyStoreBackend,
  type ReleaseRefusal,
  type WebKey,
} from '@sovereignfs/crypto/web';
import { APP_KEYS_DATABASE, SIGNER } from './page-store.js';
import { trimTrailingSlashes } from './slashes.js';

export type { OpenedIdentity, ReleaseRefusal, SharedKeyRecord } from '@sovereignfs/crypto/web';
export {
  CHUNK_BYTES,
  decryptBytes,
  decryptContent,
  encryptBytes,
  encryptContent,
  formatKit,
  importDocumentKey,
} from '@sovereignfs/crypto/web';
export type { ContentTarget } from '@sovereignfs/crypto/web';

/** A person's public keys for this app, as `sv.as(person).keys.person(sub)` gives them (the Core API's `PersonKeys`). */
export type PersonKeys = {
  readonly sub: string;
  readonly receivingKey: string;
  readonly signingKey: string;
  readonly signature: string;
  readonly accountSigningKey: string;
};

/** The person's own keys, as `sv.as(person).keys.me()` gives them (the Core API's `MyKeys`). */
export type MyKeys = PersonKeys & {
  readonly wrapped: { readonly receive: WrapRecord; readonly sign: WrapRecord };
};

/** A person whose keys verified, and whose account's signing key is the one this browser remembers for them. */
export type CheckedPerson = PersonKeys & { readonly checked: true };

/** Why a person's keys were not taken: their signature does not verify, or their account's signing key changed (sdk §9.4). */
export type PersonRefusal = 'signature' | 'changed';

export type AppKeysOptions = {
  /** Core's address, the instance's: `https://id.example.com`. */
  core: string;
  /** The app's client id. */
  clientId: string;
  /** The app's key return address, exactly as registered with core (`encryption.return` in the manifest, made absolute). */
  returnTo: string;
  /** Where the app's server answers with the session's key secret. `/auth/key-secret` unless changed. */
  secretPath?: string;
  /** For tests: where things are kept, the network, the address bar and the clock. */
  backend?: KeyStoreBackend;
  fetch?: typeof fetch;
  location?: Pick<Location, 'hash' | 'pathname' | 'search' | 'assign'>;
  history?: Pick<History, 'replaceState'>;
  now?: () => number;
};

/** What `open()` found: the app key, or a browser that must be unlocked first (show `LockedState`, with `unlock()` as its action). */
export type Opened =
  { readonly state: 'open'; readonly key: WebKey } | { readonly state: 'locked' };

/** What `receive()` came to. `returnPath` is where the person was when `unlock()` was called. */
export type Received =
  | { readonly ok: true; readonly returnPath: string }
  | {
      readonly ok: false;
      readonly reason: ReleaseRefusal | 'no-answer' | 'no-request' | 'no-session';
    };

/** A request is answered within this, or it is dropped. */
const PENDING_MS = 10 * 60 * 1000;
const PENDING = (state: string) => `pending:${state}`;
const REQUEST_WRAP = 'request-wrap';

/**
 * A request waiting for core's answer. Its private key is kept wrapped (pkcs8, AES-GCM) by a key of this browser's that cannot be
 * exported, never as a `CryptoKey` of a curve: WebKit's IndexedDB (Safari, and every browser on iOS) accepts an X25519 key without an
 * error and does not keep it, so the request was gone by the time core answered. An AES key it keeps.
 */
interface Pending {
  readonly wrapped: Uint8Array<ArrayBuffer>;
  readonly iv: Uint8Array<ArrayBuffer>;
  readonly publicKey: Uint8Array;
  readonly at: number;
  readonly returnPath: string;
}

const isPending = (value: unknown): value is Pending => {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.wrapped instanceof Uint8Array &&
    v.iv instanceof Uint8Array &&
    v.publicKey instanceof Uint8Array &&
    typeof v.at === 'number' &&
    typeof v.returnPath === 'string'
  );
};

/** A path on the app and nothing else. */
const localPath = (value: string | undefined): string =>
  value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/';

export function appKeys(options: AppKeysOptions) {
  const backend = options.backend ?? indexedDbBackend(APP_KEYS_DATABASE);
  const store = new KeyStore(backend);
  const http = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const where = () => options.location ?? globalThis.location;
  const now = options.now ?? Date.now;
  const core = trimTrailingSlashes(options.core);

  /** The session's secret and whose session it is, from the app's own server, or `undefined` with no session. */
  async function sessionSecret(): Promise<{ sub: string; secret: Uint8Array } | undefined> {
    const response = await http(options.secretPath ?? '/auth/key-secret', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!response.ok) return undefined;
    const body = (await response.json()) as { sub?: unknown; secret?: unknown };
    const secret = typeof body.secret === 'string' ? fromBase64Url(body.secret) : undefined;
    if (typeof body.sub !== 'string' || secret?.length !== 32) return undefined;
    return { sub: body.sub, secret };
  }

  /**
   * Checks a person's keys (sdk §9.4): their account signed them, and that account's signing key is the one this browser remembers
   * for the person, or, the first time, is remembered. A changed one is refused until `trustChanged` says to go on: that is what
   * makes a key the server swapped visible.
   */
  async function checkPerson(
    person: PersonKeys,
  ): Promise<{ ok: true; person: CheckedPerson } | { ok: false; reason: PersonRefusal }> {
    if (!(await signedByAccount(person, options.clientId)))
      return { ok: false, reason: 'signature' };
    const remembered = (await backend.get(SIGNER(person.sub))) as string | undefined;
    if (remembered === undefined) await backend.set(SIGNER(person.sub), person.accountSigningKey);
    else if (remembered !== person.accountSigningKey) return { ok: false, reason: 'changed' };
    return { ok: true, person: { ...person, checked: true } };
  }

  /** The key a request's private key is wrapped with: AES-GCM, made once for this browser, not exportable. */
  async function requestWrap(): Promise<WebKey> {
    const found = await backend.get(REQUEST_WRAP);
    if (found instanceof CryptoKey) return found;
    const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'wrapKey',
      'unwrapKey',
    ]);
    await backend.set(REQUEST_WRAP, made);
    return made;
  }

  /** A request's private key, unwrapped and not exportable, or `undefined` when it does not open here. */
  async function openPending(pending: Pending): Promise<WebKey | undefined> {
    try {
      return await crypto.subtle.unwrapKey(
        'pkcs8',
        pending.wrapped,
        await requestWrap(),
        { name: 'AES-GCM', iv: pending.iv },
        { name: 'X25519' },
        false,
        ['deriveBits'],
      );
    } catch {
      return undefined;
    }
  }

  return {
    /** The app key, while this browser holds it for this session. With no session, what it kept is forgotten. */
    async open(): Promise<Opened> {
      const session = await sessionSecret();
      if (!session) {
        await store.forget();
        return { state: 'locked' };
      }
      const bytes = await store.open(session.secret);
      if (!bytes) return { state: 'locked' };
      try {
        return { state: 'open', key: await importWrappingKey(bytes) };
      } finally {
        bytes.fill(0);
      }
    },

    /** Sends the person to core's key release. `returnPath` is where `receive()` says to go back to; the current page unless given. */
    async unlock(returnPath?: string): Promise<void> {
      // Made exportable only to be wrapped at once; the extractable key is kept nowhere.
      const pair = (await crypto.subtle.generateKey({ name: 'X25519' }, true, [
        'deriveBits',
      ])) as CryptoKeyPair;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const wrapped = new Uint8Array(
        await crypto.subtle.wrapKey('pkcs8', pair.privateKey, await requestWrap(), {
          name: 'AES-GCM',
          iv,
        }),
      );
      const state = newReleaseState();
      const here = where();
      const pending: Pending = {
        wrapped,
        iv,
        publicKey: await publicKeyBytes(pair.publicKey),
        at: now(),
        returnPath: localPath(returnPath ?? `${here.pathname}${here.search}`),
      };
      await backend.set(PENDING(state), pending);
      const query = new URLSearchParams({
        client_id: options.clientId,
        return_to: options.returnTo,
        request: toBase64Url(pending.publicKey),
        state,
      });
      here.assign(`${core}/keys/release?${query.toString()}`);
    },

    /** On the key return page: takes core's answer, checks it (RFC 0005 §4 step 5), and keeps the app key. */
    async receive(): Promise<Received> {
      const here = where();
      const fragment = new URLSearchParams(here.hash.replace(/^#/, ''));
      // Out of the address before anything else: history, a reload, a shared link, a script that reads it.
      (options.history ?? globalThis.history).replaceState(
        null,
        '',
        `${here.pathname}${here.search}`,
      );
      const key = fragment.get('sv_key');
      const sig = fragment.get('sv_sig');
      const state = fragment.get('state');
      if (!key || !sig || !state) return { ok: false, reason: 'no-answer' };

      // One use: the request is taken and deleted whatever comes next. A page that did not ask holds none.
      const pending = await backend.get(PENDING(state));
      await backend.delete(PENDING(state));
      if (!isPending(pending) || now() - pending.at > PENDING_MS)
        return { ok: false, reason: 'no-request' };
      const privateKey = await openPending(pending);
      if (!privateKey) return { ok: false, reason: 'no-request' };

      const session = await sessionSecret();
      if (!session) return { ok: false, reason: 'no-session' };
      const remembered = (await backend.get(SIGNER(session.sub))) as string | undefined;
      try {
        const opened = await openRelease({
          answer: { key, sig },
          target: { clientId: options.clientId, returnTo: options.returnTo, state },
          recipient: { privateKey, publicKey: pending.publicKey },
          sub: session.sub,
          signingPublic: remembered,
          now: now(),
        });
        try {
          if (!remembered) await backend.set(SIGNER(session.sub), opened.signingPublic);
          await store.keep(opened.appKey, session.secret);
        } finally {
          opened.appKey.fill(0);
        }
        return { ok: true, returnPath: pending.returnPath };
      } catch (error) {
        if (error instanceof ReleaseError) return { ok: false, reason: error.reason };
        throw error;
      }
    },

    /** Forgets the kept app key: signing out of the app. */
    forget: () => store.forget(),

    checkPerson,

    /** The person using the app said to go on with a person whose key changed: remember the new one. */
    async trustChanged(person: PersonKeys): Promise<void> {
      if (!(await signedByAccount(person, options.clientId))) {
        throw new TypeError('These keys are not signed by their account.');
      }
      await backend.set(SIGNER(person.sub), person.accountSigningKey);
    },

    /**
     * The person's own two key pairs for this app, opened with the app key: checked as `checkPerson` checks anyone's, so a server that
     * swapped them is refused here too.
     */
    async identity(
      key: WebKey,
      me: MyKeys,
    ): Promise<{ ok: true; identity: OpenedIdentity } | { ok: false; reason: PersonRefusal }> {
      const checked = await checkPerson(me);
      if (!checked.ok) return checked;
      const identity = await openAppIdentity(
        key,
        {
          receive: { publicKey: me.receivingKey, privateKey: me.wrapped.receive },
          sign: { publicKey: me.signingKey, privateKey: me.wrapped.sign },
        },
        me.sub,
        options.clientId,
      );
      return { ok: true, identity };
    },

    /** A new document key: 32 random bytes. Made again at the next write after a reader is removed (RFC 0005 §8). */
    newDocumentKey: (): Uint8Array => newKey(),

    /** Seals a document key to a reader for one document, signed with the person's own signing key for this app. */
    share(input: {
      readonly documentKey: Uint8Array;
      readonly documentId: string;
      readonly to: CheckedPerson;
      readonly identity: OpenedIdentity;
    }): Promise<SharedKeyRecord> {
      return shareDocumentKey({
        documentKey: input.documentKey,
        target: { documentId: input.documentId, readerSub: input.to.sub },
        readerReceivingKey: publicKeyFrom(input.to.receivingKey),
        sharerSigningKey: input.identity.sign.privateKey,
      });
    },

    /**
     * Opens a document key shared with the person: the sharer's signature first, then the person's receiving key. The caller
     * overwrites the bytes once it has made the content key.
     */
    openShared(input: {
      readonly record: unknown;
      readonly documentId: string;
      readonly me: { readonly sub: string };
      readonly from: CheckedPerson;
      readonly identity: OpenedIdentity;
    }): Promise<Uint8Array> {
      return openDocumentKey({
        record: input.record,
        target: { documentId: input.documentId, readerSub: input.me.sub },
        reader: input.identity.receive,
        sharerSigningPublicKey: publicKeyFrom(input.from.signingKey),
      });
    },
  };
}

/** Whether a person's two public keys for this app carry their account's signature. */
async function signedByAccount(person: PersonKeys, clientId: string): Promise<boolean> {
  try {
    return await verifyAppKeys(
      publicKeyFrom(person.accountSigningKey),
      person.sub,
      clientId,
      { receive: publicKeyFrom(person.receivingKey), sign: publicKeyFrom(person.signingKey) },
      person.signature,
    );
  } catch {
    return false;
  }
}

export type AppKeys = ReturnType<typeof appKeys>;
