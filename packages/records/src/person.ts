import { type Bytes, fromBase64url, fromUtf8, toBase64url, utf8 } from './bytes.js';
import { canonical } from './canonical.js';
import { type Keyring, readKeys, writtenKeys } from './keyring.js';
import { DoesNotOpen } from './seal.js';
import {
  appName,
  HANDED_KEYRING,
  isPublicKey,
  isPublicKeys,
  isUuid,
  PERSON_KEYS,
} from './shape.js';

export { isPublicKeys };

/**
 * **A person's own key pairs for an app,** for a book that several people share. **Not yet reviewed by anybody outside.**
 *
 * - One **signs** (Ed25519): what they write in a book (`sign.ts`), and a keyring they hand on.
 * - One **receives** (X25519): a keyring handed to them.
 *
 * They are made on the device. The public halves are on the server beside the account; the private ones are locked with the person's app key, as a keyring is,
 * and the server keeps them that way. Under core the SDK's own pairs are used instead.
 *
 * **Which public keys are somebody's is not settled here.** A server could give out keys of its own making; the app checks them against what the book says.
 */
export interface PublicKeys {
  /** Ed25519, 32 bytes. */
  readonly sign: string;
  /** X25519, 32 bytes. */
  readonly receive: string;
}
export interface PersonKeys {
  readonly sign: CryptoKey;
  readonly receive: CryptoKey;
  readonly public: PublicKeys;
}
/** Whose keys, of which app. They are bound to both. */
export interface Holder {
  readonly app: string;
  readonly person: string;
}

const boundTo = ({ app, person }: Holder) => utf8(`${appName(app)}/person-keys/v1|${person}`);

const raw = async (key: CryptoKey) =>
  toBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', key)));
const pkcs8 = async (key: CryptoKey) =>
  toBase64url(new Uint8Array(await crypto.subtle.exportKey('pkcs8', key)));

async function privateKeys(
  sign: Bytes,
  receive: Bytes,
): Promise<Pick<PersonKeys, 'sign' | 'receive'>> {
  return {
    sign: await crypto.subtle.importKey('pkcs8', sign, 'Ed25519', false, ['sign']),
    receive: await crypto.subtle.importKey('pkcs8', receive, 'X25519', false, ['deriveBits']),
  };
}

/**
 * New key pairs, and the private halves locked with the app key as `pk1.<nonce>.<sealed>`. What is returned cannot be read out by a script; only the locked
 * copy holds the private keys as bytes.
 */
export async function makePersonKeys(
  appKey: CryptoKey,
  holder: Holder,
): Promise<{ keys: PersonKeys; locked: string }> {
  const sign = (await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const receive = (await crypto.subtle.generateKey('X25519', true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const publicKeys = { sign: await raw(sign.publicKey), receive: await raw(receive.publicKey) };
  const written = {
    sign: await pkcs8(sign.privateKey),
    receive: await pkcs8(receive.privateKey),
    public: publicKeys,
  };
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: boundTo(holder) },
    appKey,
    utf8(JSON.stringify(written)),
  );
  const locked = `pk1.${toBase64url(nonce)}.${toBase64url(new Uint8Array(sealed))}`;
  const keys = {
    ...(await privateKeys(fromBase64url(written.sign), fromBase64url(written.receive))),
    public: publicKeys,
  };
  return { keys, locked };
}

/** The keys again, from the locked copy. Throws `DoesNotOpen` for one that is another person's or app's, or was changed. */
export async function unlockPersonKeys(
  appKey: CryptoKey,
  locked: string,
  holder: Holder,
): Promise<PersonKeys> {
  const [, nonce, sealed] = PERSON_KEYS.exec(locked) ?? [];
  if (!nonce || !sealed) throw new DoesNotOpen();
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(nonce), additionalData: boundTo(holder) },
      appKey,
      fromBase64url(sealed),
    );
    const written = JSON.parse(fromUtf8(new Uint8Array(plain))) as {
      sign: string;
      receive: string;
      public: { sign: string; receive: string };
    };
    if (!isPublicKeys(written.public)) throw new DoesNotOpen();
    return {
      ...(await privateKeys(fromBase64url(written.sign), fromBase64url(written.receive))),
      public: { sign: written.public.sign, receive: written.public.receive },
    };
  } catch {
    throw new DoesNotOpen();
  }
}

/** A keyring with one epoch more: a new random key, after somebody left. The ones before stay, so that what was written under them still opens. */
export function nextEpoch(keyring: Keyring): Keyring {
  const next = new Map(keyring);
  next.set(Math.max(...keyring.keys()) + 1, crypto.getRandomValues(new Uint8Array(32)));
  return next;
}

const LABEL = 'sovereignfs/records/handed/v1|';

/** What a handed-on keyring is bound to, and what its giver signs. */
const handedText = (
  app: string,
  book: string,
  from: string,
  to: string,
  parts: readonly string[],
): Bytes => utf8(LABEL + canonical([appName(app), book, from, to, ...parts]));

async function wrappingKey(shared: ArrayBuffer, info: Bytes): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * **A keyring handed to another member:** sealed to their receiving key, so that only they open it, and signed by the giver, so that they know who gave it.
 * `bh1.<giver>.<one-time key>.<nonce>.<sealed>.<signature>`. Bound to the app, the book, the giver and the one it is for.
 */
export async function handKeyring({
  app,
  book,
  keyring,
  from,
  to,
  about = {},
}: {
  readonly app: string;
  readonly book: string;
  readonly keyring: Keyring;
  readonly from: { readonly person: string; readonly sign: CryptoKey };
  readonly to: { readonly person: string; readonly receive: string };
  /** What the app gives with it, sealed with it, such as where the book's keys start from. */
  readonly about?: Readonly<Record<string, unknown>>;
}): Promise<string> {
  if (!isUuid(book)) throw new TypeError('a book id is a UUID');
  const theirs = await crypto.subtle.importKey(
    'raw',
    fromBase64url(to.receive),
    'X25519',
    false,
    [],
  );
  const once = (await crypto.subtle.generateKey('X25519', true, ['deriveBits'])) as CryptoKeyPair;
  const shared = await crypto.subtle.deriveBits(
    { name: 'X25519', public: theirs },
    once.privateKey,
    256,
  );
  const oncePublic = await raw(once.publicKey);
  const info = handedText(app, book, from.person, to.person, [oncePublic, to.receive]);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: info },
    await wrappingKey(shared, info),
    utf8(JSON.stringify({ keys: writtenKeys(keyring), about })),
  );
  const parts = [oncePublic, toBase64url(nonce), toBase64url(new Uint8Array(sealed))];
  const sig = await crypto.subtle.sign(
    'Ed25519',
    from.sign,
    handedText(app, book, from.person, to.person, parts),
  );
  return ['bh1', toBase64url(utf8(from.person)), ...parts, toBase64url(new Uint8Array(sig))].join(
    '.',
  );
}

/** Who says they handed it on, before it is opened: so that the app knows whose keys to check it with. `undefined` for what is not one. */
export function giverOf(handed: string): string | undefined {
  const [, giver] = HANDED_KEYRING.exec(handed) ?? [];
  if (!giver) return undefined;
  try {
    return fromUtf8(fromBase64url(giver));
  } catch {
    return undefined;
  }
}

/**
 * Opens a keyring handed to this person. **The giver's signature is checked first,** with the signing keys the app says are theirs; then it is opened with the
 * person's receiving key. Throws `DoesNotOpen` for anything else: another book, another person, a signature by nobody in `giverKeys`, a change.
 */
export async function openHanded({
  app,
  book,
  handed,
  me,
  giverKeys,
}: {
  readonly app: string;
  readonly book: string;
  readonly handed: string;
  readonly me: { readonly person: string; readonly keys: PersonKeys };
  readonly giverKeys: readonly string[];
}): Promise<{ keyring: Keyring; from: string; about: Readonly<Record<string, unknown>> }> {
  const [, , oncePublic, nonce, sealed, sig] = HANDED_KEYRING.exec(handed) ?? [];
  const from = giverOf(handed);
  if (!from || !oncePublic || !nonce || !sealed || !sig) throw new DoesNotOpen();
  const parts = [oncePublic, nonce, sealed];
  const text = handedText(app, book, from, me.person, parts);
  let signed = false;
  for (const written of giverKeys) {
    if (!isPublicKey(written)) continue;
    const key = await crypto.subtle.importKey('raw', fromBase64url(written), 'Ed25519', false, [
      'verify',
    ]);
    if (await crypto.subtle.verify('Ed25519', key, fromBase64url(sig), text)) signed = true;
  }
  if (!signed) throw new DoesNotOpen();
  try {
    const once = await crypto.subtle.importKey(
      'raw',
      fromBase64url(oncePublic),
      'X25519',
      false,
      [],
    );
    const shared = await crypto.subtle.deriveBits(
      { name: 'X25519', public: once },
      me.keys.receive,
      256,
    );
    const info = handedText(app, book, from, me.person, [oncePublic, me.keys.public.receive]);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(nonce), additionalData: info },
      await wrappingKey(shared, info),
      fromBase64url(sealed),
    );
    const { keys, about } = JSON.parse(fromUtf8(new Uint8Array(plain))) as Record<string, unknown>;
    if (typeof about !== 'object' || about === null || Array.isArray(about))
      throw new DoesNotOpen();
    return { keyring: readKeys(keys), from, about: about as Record<string, unknown> };
  } catch {
    throw new DoesNotOpen();
  }
}

const boundText = (app: string, book: string, member: string, receive: string) =>
  utf8(`sovereignfs/records/receive/v1|${canonical([appName(app), book, member, receive])}`);

/**
 * **A member's receiving key, signed with their signing key,** for the book: so that a device that hands them the keys seals them to a key that is theirs, and
 * not to one the server puts in its place.
 */
export async function bindReceive(
  sign: CryptoKey,
  { app, book, member, receive }: { app: string; book: string; member: string; receive: string },
): Promise<string> {
  return toBase64url(
    new Uint8Array(
      await crypto.subtle.sign('Ed25519', sign, boundText(app, book, member, receive)),
    ),
  );
}

/** Whether a receiving key was signed by one of these signing keys, for this member of this book. */
export async function isBoundReceive(
  signKeys: readonly string[],
  {
    app,
    book,
    member,
    receive,
    sig,
  }: { app: string; book: string; member: string; receive: string; sig: string },
): Promise<boolean> {
  if (!isPublicKey(receive) || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return false;
  for (const written of signKeys) {
    if (!isPublicKey(written)) continue;
    const key = await crypto.subtle.importKey('raw', fromBase64url(written), 'Ed25519', false, [
      'verify',
    ]);
    if (
      await crypto.subtle.verify(
        'Ed25519',
        key,
        fromBase64url(sig),
        boundText(app, book, member, receive),
      )
    )
      return true;
  }
  return false;
}
