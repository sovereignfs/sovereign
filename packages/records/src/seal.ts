import { type Bytes, utf8 } from './bytes.js';
import { headerOf, MAX_SEALED_CONTENT, RANDOM, TAG, type Target } from './shape.js';

/**
 * One small value, sealed whole: AES-256-GCM under a key made for that value alone. **Not yet reviewed by anybody outside.**
 *
 * ```
 * header = "SVE1", 1 (the suite), 65536 (4 bytes), version (4), length of the id (2), id, 32 random bytes
 * key    = HKDF-SHA-256(sealing key, salt = the random bytes, info = "sovereign/1/content")
 * sealed = header, AES-256-GCM(key, nonce = 0 in 11 bytes and then 1, authenticated with it = the header)
 * ```
 *
 * It is the format of `encryptBytes` in `@sovereignfs/sdk/keys`, which goes through streams made for whole files and is too slow for the thousands of
 * records of a book. Each opens what the other wrote, and `seal.test.ts` holds that. Here a value is one chunk, so at most 64 KiB.
 *
 * - **What it is for is inside:** the id and the version are authenticated, and a value asked for as anything else does not open.
 * - **No key and nonce are ever used twice,** because the key comes from fresh random bytes each time.
 */
const INFO = utf8('sovereign/1/content');
/** The first chunk, 0, which is also the last, 1. */
const NONCE = Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);

/** It did not open: another key, another id or version, or changed bytes. Which one cannot be told, and is not said. */
export class DoesNotOpen extends Error {
  override name = 'DoesNotOpen';
  constructor() {
    super('It does not open.');
  }
}

/** 32 bytes as a key that seals and opens, and that no script can read back. */
export async function sealingKey(raw: Bytes): Promise<CryptoKey> {
  if (raw.length !== 32) throw new TypeError('a sealing key is 32 bytes');
  return crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
}

const valueKey = (key: CryptoKey, random: Bytes, use: 'encrypt' | 'decrypt') =>
  crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: random, info: INFO },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  );

export async function seal(key: CryptoKey, target: Target, content: Bytes): Promise<Bytes> {
  if (content.length > MAX_SEALED_CONTENT) throw new TypeError('too large to seal as one value');
  const random = crypto.getRandomValues(new Uint8Array(RANDOM));
  const header = headerOf(target, random);
  const body = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: NONCE, additionalData: header },
    await valueKey(key, random, 'encrypt'),
    content,
  );
  const sealed = new Uint8Array(header.length + body.byteLength);
  sealed.set(header);
  sealed.set(new Uint8Array(body), header.length);
  return sealed;
}

/** The content, if `sealed` was made with this key for exactly this id and version. Throws `DoesNotOpen` for anything else. */
export async function open(key: CryptoKey, target: Target, sealed: Bytes): Promise<Bytes> {
  const length = headerOf(target, new Uint8Array(RANDOM)).length;
  if (sealed.length < length + TAG) throw new DoesNotOpen();
  const random = sealed.slice(length - RANDOM, length);
  // The header it must have, and not the one it says it has.
  const header = headerOf(target, random);
  if (!header.every((byte, i) => sealed[i] === byte)) throw new DoesNotOpen();
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: NONCE, additionalData: header },
        await valueKey(key, random, 'decrypt'),
        sealed.subarray(length),
      ),
    );
  } catch {
    throw new DoesNotOpen();
  }
}
