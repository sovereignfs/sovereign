import { utf8 } from './bytes.js';

/** The ids of records: UUIDs, in lower case, made on the device. */

/** The usual id: random. */
export const newId = (): string => crypto.randomUUID();

/**
 * The id of something that two devices could each make, such as the bill of one day: the same parts give the same id, so the second to arrive meets the
 * first instead of being there twice. It is the start of an HMAC, marked as a UUID of version 8.
 *
 * **A keyed hash and never a plain one:** the server could try a plain one, a date at a time, and learn when bills are due.
 *
 * The parts are hashed as JSON, so that `['ab', 'c']` and `['a', 'bc']` are two things. What they are for each kind may never change.
 */
export async function madeId(
  ids: CryptoKey,
  ...parts: readonly [string, ...string[]]
): Promise<string> {
  const mac = await crypto.subtle.sign('HMAC', ids, utf8(JSON.stringify(parts)));
  const bytes = new Uint8Array(mac, 0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x80;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
