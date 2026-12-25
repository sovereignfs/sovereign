import { type Bytes, fromBase64url, toBase64url, utf8 } from './bytes.js';

/**
 * What the device and the server both know about a sealed record: what one looks like from outside. **The server uses this and `bytes.ts` and
 * nothing else of the device's** (`shape.test.ts` holds that), and nothing in it opens anything.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[48][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);

/** A book's keyring, locked with a person's own key. */
export const WRAPPED_KEYRING = /^bk1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{40,8192})$/;

/** A book's keyring handed to a member by another, sealed to them and signed (`person.ts`): the giver, a one-time key, a nonce, the sealed keys, the signature. */
export const HANDED_KEYRING =
  /^bh1\.([A-Za-z0-9_-]{1,172})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{40,8192})\.([A-Za-z0-9_-]{86})$/;

/** A keyring as the server keeps it for a member: locked by them, or handed to them. */
export const isKeyringText = (value: unknown): value is string =>
  typeof value === 'string' && (WRAPPED_KEYRING.test(value) || HANDED_KEYRING.test(value));

/** A person's two public keys (`person.ts`): Ed25519 and X25519, 32 bytes each. */
const PUBLIC_KEY = /^[A-Za-z0-9_-]{43}$/;
export const isPublicKey = (value: unknown): value is string =>
  typeof value === 'string' && PUBLIC_KEY.test(value);
export const isPublicKeys = (value: unknown): value is { sign: string; receive: string } =>
  typeof value === 'object' &&
  value !== null &&
  isPublicKey((value as { sign?: unknown }).sign) &&
  isPublicKey((value as { receive?: unknown }).receive);

/** What an invitation gives, sealed with a key from the secret in its link (`invite.ts`). The server keeps it and cannot open it. */
export const INVITATION = /^bi1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{40,16384})$/;
/** A door or a proof of an invitation, or the hash of one: 32 bytes. */
export const isSecretText = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
/** SHA-256 of the bytes a text stands for, written as text: what the server keeps of a door, and the group of a proof. */
export async function hashOf(text: string): Promise<string> {
  return toBase64url(new Uint8Array(await crypto.subtle.digest('SHA-256', fromBase64url(text))));
}

/** A person's private keys, locked with their own app key (`person.ts`). */
export const PERSON_KEYS = /^pk1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{100,4096})$/;

/** A version and an epoch: whole numbers from 1. */
export const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 0xffffffff;

const STEPS = [256, 512, 1024, 2048, 4096];
/** Before the content is its length. */
export const LENGTH = 4;

/** The size content is padded to: the first step that holds it. */
export function paddedSize(content: number): number {
  const size = LENGTH + content;
  return STEPS.find((step) => step >= size) ?? Math.ceil(size / 4096) * 4096;
}

/** The most one sealed value holds. */
export const MAX_SEALED_CONTENT = 64 * 1024;

/** What a sealed value was made for. */
export interface Target {
  readonly id: string;
  readonly version: number;
}

const FIXED = 15;
export const RANDOM = 32;
export const TAG = 16;
const MAGIC = utf8('SVE1');

/** What stands before a sealed value; `seal.ts` says what each part is. */
export function headerOf({ id, version }: Target, random: Uint8Array): Bytes {
  const name = utf8(id);
  if (name.length === 0 || name.length > 0xffff) throw new TypeError('an id is 1 to 65535 bytes');
  if (!Number.isInteger(version) || version < 0 || version > 0xffffffff)
    throw new TypeError('a version is a whole number below 2^32');
  const header = new Uint8Array(FIXED + name.length + RANDOM);
  const view = new DataView(header.buffer);
  header.set(MAGIC);
  view.setUint8(4, 1);
  view.setUint32(5, MAX_SEALED_CONTENT);
  view.setUint32(9, version);
  view.setUint16(13, name.length);
  header.set(name, FIXED);
  header.set(random, FIXED + name.length);
  return header;
}

/**
 * The short name of an app, such as `ledger`. **It is sealed into everything the app writes and never changes,** so that what one app wrote does not open in
 * another.
 */
const APP = /^[a-z][a-z0-9-]{0,31}$/;
export function appName(app: string): string {
  if (!APP.test(app)) throw new TypeError('the name of an app is a short word in lower case');
  return app;
}

export const recordTarget = (app: string, book: string, id: string, version: number): Target => ({
  id: `${appName(app)}/${book}/${id}`,
  version,
});

/**
 * Whether bytes look like this record, sealed: made for its book, id and version, and of a size that padding gives. The server asks it, so that a fault in a
 * device cannot leave a record that never opens, or one whose size says how long a note is. Whether it opens, only the device can know.
 */
export function looksSealed(target: Target, body: Uint8Array): boolean {
  const header = headerOf(target, new Uint8Array(RANDOM));
  const content = body.length - header.length - TAG;
  if (content < LENGTH || content > MAX_SEALED_CONTENT) return false;
  if (paddedSize(content - LENGTH) !== content) return false;
  return header.subarray(0, header.length - RANDOM).every((byte, i) => body[i] === byte);
}

/** What one request may hold. The device cuts what it sends to fit, so both must agree. */
export const LIMITS = {
  /** Records in a batch, which is stored whole or not at all. */
  recordsInBatch: 100,
  /** Bytes of the sealed records in a batch. */
  bytesInBatch: 2 * 1024 * 1024,
  batchesInRequest: 100,
  /** Bytes of a whole request, as it is sent. */
  request: 4 * 1024 * 1024,
} as const;

/**
 * **The newest batch a device was told of:** its number, and a mark that no other batch ever has, not even one with the same number on a server that was put
 * back from a backup. The device shows it with whatever it asks, and so finds out that this is not the server it knew.
 */
export interface Seen {
  readonly seq: number;
  readonly mark: string;
}
/**
 * **A mark for one act of storing a batch,** made from what the server keeps of it anyway: its id, which is random, and the moment. After a backup is put back
 * the same numbers are given again, but to other batches, or to the same one at another moment. So nothing has to be changed or remembered when that is done.
 * It is a hash, so that nobody in a book learns the ids and times of the others' batches.
 */
export async function markOf(batch: string, storedAt: number): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', utf8(`${batch}.${storedAt}`));
  return toBase64url(new Uint8Array(hash)).slice(0, 22);
}
const MARK = /^[A-Za-z0-9_-]{22}$/;
const SEEN = /^([1-9]\d{0,14})\.([A-Za-z0-9_-]{22})$/;
export const isMark = (value: unknown): value is string =>
  typeof value === 'string' && MARK.test(value);
/**
 * The header it is shown in. A server from before marks takes no notice of it, and it is not in the address, so that no log of addresses has it.
 */
export const SEEN_HEADER = 'x-records-seen';
export const seenText = ({ seq, mark }: Seen): string => `${seq}.${mark}`;
export function seenIn(text: string): Seen | undefined {
  const [, seq, mark] = SEEN.exec(text) ?? [];
  return seq && mark ? { seq: Number(seq), mark } : undefined;
}
/**
 * What a server says to that. `known`: it has that very batch. `other`: it has another one with that number, or none so new. `forgotten`: the batch is older
 * than the server remembers them, so it cannot say.
 */
export type Recognised = 'known' | 'other' | 'forgotten';
