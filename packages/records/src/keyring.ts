import { type Bytes, fromBase64url, fromUtf8, toBase64url, utf8 } from './bytes.js';
import { DoesNotOpen, sealingKey } from './seal.js';
import { appName, isUuid, WRAPPED_KEYRING } from './shape.js';

/**
 * A book's keys, on the device. **Not yet reviewed by anybody outside.**
 *
 * - **The keyring** is one key of 32 random bytes for each epoch. An epoch is a new key from some moment on, for when somebody leaves a shared book; a book of
 *   one person has epoch 1. The server keeps it wrapped under the person's own app key, which it never has.
 * - **Two keys are made from it** and are what the rest of the app is given: a record key for each epoch, which seals, and one id key, from the first epoch.
 *   Neither gives back the keyring.
 */
export type Keyring = ReadonlyMap<number, Bytes>;

const KEY = 32;

/** Whose keyring, of which app and book. It is bound to all three. */
export interface Owner {
  readonly app: string;
  readonly person: string;
  readonly book: string;
}

export const newKeyring = (): Keyring =>
  new Map([[1, crypto.getRandomValues(new Uint8Array(KEY))]]);

const boundTo = ({ app, person, book }: Owner) =>
  utf8(`${appName(app)}/keyring/v1|${person}|${book}`);

/** `bk1.<nonce>.<sealed>`, which only the person's app key opens. */
export async function wrapKeyring(
  appKey: CryptoKey,
  keyring: Keyring,
  owner: Owner,
): Promise<string> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: boundTo(owner) },
    appKey,
    utf8(JSON.stringify(writtenKeys(keyring))),
  );
  return `bk1.${toBase64url(nonce)}.${toBase64url(new Uint8Array(sealed))}`;
}

/** Throws `DoesNotOpen` for one that is another person's, app's or book's, or was changed. */
export async function unwrapKeyring(
  appKey: CryptoKey,
  wrapped: string,
  owner: Owner,
): Promise<Keyring> {
  const [, nonce, sealed] = WRAPPED_KEYRING.exec(wrapped) ?? [];
  if (!nonce || !sealed) throw new DoesNotOpen();
  let keys: unknown;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(nonce), additionalData: boundTo(owner) },
      appKey,
      fromBase64url(sealed),
    );
    keys = JSON.parse(fromUtf8(new Uint8Array(plain)));
  } catch {
    throw new DoesNotOpen();
  }
  return readKeys(keys);
}

/** The keys as JSON, which is to be locked before it goes anywhere. */
export const writtenKeys = (keyring: Keyring): Readonly<Record<string, string>> =>
  Object.fromEntries([...keyring].map(([epoch, key]) => [epoch, toBase64url(key)]));

export function readKeys(keys: unknown): Keyring {
  if (typeof keys !== 'object' || keys === null) throw new DoesNotOpen();
  const keyring = new Map<number, Bytes>();
  for (const [epoch, key] of Object.entries(keys)) {
    const bytes =
      typeof key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(key) ? fromBase64url(key) : undefined;
    if (!/^[1-9]\d{0,8}$/.test(epoch) || bytes?.length !== KEY) throw new DoesNotOpen();
    keyring.set(Number(epoch), bytes);
  }
  // Without the first epoch the ids that are made from something would come out different.
  if (!keyring.has(1)) throw new DoesNotOpen();
  return keyring;
}

async function derive(key: Bytes, info: string): Promise<Bytes> {
  const base = await crypto.subtle.importKey('raw', key, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: utf8(info) },
      base,
      KEY * 8,
    ),
  );
}

/** What an open book works with. None of it can be read back by a script. */
export interface BookKeys {
  readonly app: string;
  readonly book: string;
  /** The newest epoch, which is what is written with. */
  readonly epoch: number;
  readonly records: ReadonlyMap<number, CryptoKey>;
  readonly ids: CryptoKey;
}

export async function bookKeys(app: string, keyring: Keyring, book: string): Promise<BookKeys> {
  appName(app);
  if (!isUuid(book)) throw new TypeError('a book id is a UUID');
  const first = keyring.get(1);
  if (!first) throw new TypeError('a keyring has a first epoch');
  const records = new Map<number, CryptoKey>();
  for (const [epoch, key] of keyring)
    records.set(epoch, await sealingKey(await derive(key, `${app}:record-key:v1|${book}`)));
  // No book in this one: a book that moves to another server gets a new id, and what was made with this key must stay the same.
  const ids = await crypto.subtle.importKey(
    'raw',
    await derive(first, `${app}:id-key:v1`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return { app, book, epoch: Math.max(...keyring.keys()), records, ids };
}
