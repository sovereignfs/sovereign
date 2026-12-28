/**
 * Byte helpers for the device vault: no `Buffer`, no `node:` import, and nothing read from a browser global when the module is
 * imported. They mirror `@sovereignfs/crypto`'s (which would bring libsodium into an app that needs none of it), so what is written here is
 * what RFC 0005 §1.2 writes: one encoding for everything that is authenticated without being encrypted.
 */

const encoder = new TextEncoder();

/** UTF-8 bytes of a string. */
export const utf8 = (text: string): Uint8Array<ArrayBuffer> =>
  encoder.encode(text) as Uint8Array<ArrayBuffer>;

/**
 * The same bytes, typed as WebCrypto's `BufferSource` wants them. Not a copy: a copy of a secret is one that nothing overwrites.
 * Every array here is over an `ArrayBuffer`; none is over a `SharedArrayBuffer`, which WebCrypto would refuse.
 */
export const source = (bytes: Uint8Array): Uint8Array<ArrayBuffer> =>
  bytes as Uint8Array<ArrayBuffer>;

/** One array holding each of `parts` in turn. */
export function concat(...parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Random bytes from the platform's generator. */
export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

/** Overwrites `bytes` with zeros: as far as JavaScript allows, a secret is not left in memory once it has been used. */
export function zero(bytes: Uint8Array): void {
  bytes.fill(0);
}

const URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Unpadded base64url, the form every binary value in the vault's records is written in. */
export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] as number;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += URL_ALPHABET[a >> 2];
    out += URL_ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    if (b !== undefined) out += URL_ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    if (c !== undefined) out += URL_ALPHABET[c & 63];
  }
  return out;
}

/**
 * Unpadded base64url to bytes, or `undefined` for anything that is not exactly that: a character outside the alphabet, padding, or a
 * length no encoding produces. Never a best guess.
 */
export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | undefined {
  if (text.length % 4 === 1) return undefined;
  const values: number[] = [];
  for (const char of text) {
    const value = URL_ALPHABET.indexOf(char);
    if (value === -1) return undefined;
    values.push(value);
  }
  const out = new Uint8Array(Math.floor((values.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < values.length; i += 4) {
    const [a = 0, b = 0, c, d] = values.slice(i, i + 4);
    out[at++] = (a << 2) | (b >> 4);
    if (c !== undefined) out[at++] = ((b & 15) << 4) | (c >> 2);
    if (d !== undefined) out[at++] = (((c ?? 0) & 3) << 6) | d;
  }
  // Bits left over in the last character must be zero, or two strings would decode alike.
  return toBase64Url(out) === text ? out : undefined;
}

/** A field: text (written as UTF-8) or bytes. */
export type Field = string | Uint8Array;

/**
 * Each field is its length, four bytes big-endian, then its bytes, after a label that names what the bytes are for. A vault id, a
 * store name and a record's id vary in length, so without the lengths a byte could move from one field into the next and the result
 * read the same: `("ab", "c")` and `("a", "bc")` must never be the same input.
 */
export function encodeFields(label: string, ...fields: readonly Field[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  for (const field of [label, ...fields]) {
    const bytes = typeof field === 'string' ? utf8(field) : field;
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, bytes.length);
    parts.push(length, bytes);
  }
  return concat(...parts);
}
