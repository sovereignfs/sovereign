import { fromBase64url, fromUtf8, toBase64url, utf8 } from './bytes.js';
import { type Keyring, readKeys, writtenKeys } from './keyring.js';
import { DoesNotOpen } from './seal.js';
import { appName, hashOf, INVITATION, isSecretText, isUuid } from './shape.js';

/**
 * **An invitation by link,** `/join/<id>#<secret>`: what is after the `#` no server sees. **Not yet reviewed by anybody outside.**
 *
 * Three things come from the secret, each its own:
 * - a key that seals what the link gives: the book, every epoch of its keys, and what the app says about it (its name, who invited);
 * - the **door**, which the person sends to join. The server keeps only its hash, and lets in once;
 * - the **proof**, which whoever invited writes into the book, and the person too when they join, so every device can see that this person came by that link.
 *   The book is sealed, so the server never sees it, and the door it does see gives no proof.
 */
export interface Invitation {
  readonly id: string;
  /** For the link only. */
  readonly secret: string;
  /** For the server: what it keeps. */
  readonly sealed: string;
  readonly doorHash: string;
  /** For the book, and never for the server. */
  readonly proof: string;
}
export interface Invited {
  readonly book: string;
  readonly keyring: Keyring;
  /** What the app put in, as it put it. */
  readonly about: Readonly<Record<string, unknown>>;
}

async function partOf(app: string, id: string, secret: string, part: 'seal' | 'door' | 'proof') {
  const base = await crypto.subtle.importKey('raw', fromBase64url(secret), 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ]);
  const info = utf8(`${appName(app)}:invitation:v1|${id}|${part}`);
  const params = { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info };
  if (part === 'seal')
    return crypto.subtle.deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
  return toBase64url(new Uint8Array(await crypto.subtle.deriveBits(params, base, 256)));
}
const aad = (app: string, id: string) => utf8(`${appName(app)}/invitation/v1|${id}`);

/** A new invitation to a book, with every epoch of its keys. */
export async function makeInvitation({
  app,
  book,
  keyring,
  about,
}: {
  readonly app: string;
  readonly book: string;
  readonly keyring: Keyring;
  readonly about: Readonly<Record<string, unknown>>;
}): Promise<Invitation> {
  if (!isUuid(book)) throw new TypeError('a book id is a UUID');
  const id = crypto.randomUUID();
  const secret = toBase64url(crypto.getRandomValues(new Uint8Array(32)));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const plain = utf8(JSON.stringify({ book, keys: writtenKeys(keyring), about }));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: aad(app, id) },
    (await partOf(app, id, secret, 'seal')) as CryptoKey,
    plain,
  );
  return {
    id,
    secret,
    sealed: `bi1.${toBase64url(nonce)}.${toBase64url(new Uint8Array(sealed))}`,
    doorHash: await hashOf((await partOf(app, id, secret, 'door')) as string),
    proof: (await partOf(app, id, secret, 'proof')) as string,
  };
}

/** What a link gives, opened with its secret. Throws `DoesNotOpen` for another secret, id or app, or anything changed. */
export async function openInvitation({
  app,
  id,
  secret,
  sealed,
}: {
  readonly app: string;
  readonly id: string;
  readonly secret: string;
  readonly sealed: string;
}): Promise<Invited> {
  const [, nonce, body] = INVITATION.exec(sealed) ?? [];
  if (!nonce || !body || !isUuid(id) || !isSecretText(secret)) throw new DoesNotOpen();
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(nonce), additionalData: aad(app, id) },
      (await partOf(app, id, secret, 'seal')) as CryptoKey,
      fromBase64url(body),
    );
    const { book, keys, about } = JSON.parse(fromUtf8(new Uint8Array(plain))) as Record<
      string,
      unknown
    >;
    if (!isUuid(book) || typeof about !== 'object' || about === null || Array.isArray(about))
      throw new DoesNotOpen();
    return { book, keyring: readKeys(keys), about: about as Record<string, unknown> };
  } catch {
    throw new DoesNotOpen();
  }
}

/** What the person sends to the server to join. */
export const doorOf = async (app: string, id: string, secret: string): Promise<string> =>
  (await partOf(app, id, secret, 'door')) as string;
/** What the person writes into the book to show they came by this link. */
export const proofOf = async (app: string, id: string, secret: string): Promise<string> =>
  (await partOf(app, id, secret, 'proof')) as string;
