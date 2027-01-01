import { type Bytes, fromBase64url, toBase64url, utf8 } from './bytes.js';
import { canonical } from './canonical.js';
import type { BookKeys } from './keyring.js';
import { type Content, type Json, NotARecord, openRecord, sealRecord } from './record.js';
import type { StoredRecord } from './record.js';
import { appName } from './shape.js';

/**
 * Who wrote a record, in a book that several people share. They all hold the book's key, so that key cannot say it. **Not yet reviewed by anybody outside.**
 *
 * Inside the sealed content, beside what the app wrote, is `s`: the member who wrote it, and an Ed25519 signature by their key over
 *
 * ```
 * "sovereignfs/records/signature/v1|" and then, as JSON with its fields in order: [app, book, record, version, epoch, member, content]
 * ```
 *
 * So a signature is good for one version of one record of one book, and for nothing else the same key signs. The server sees none of it, not even that there
 * is one.
 *
 * **Which keys are a member's is the app's to say.** This only says whether one of them made the signature.
 */
export interface Signer {
  /** The id the group knows them by, and not their account's. */
  readonly member: string;
  /** Their Ed25519 private key for this app. No script needs to be able to read it out. */
  readonly key: CryptoKey;
}
export interface Proof {
  readonly by: string;
  readonly sig: string;
  readonly epoch: number;
}
export interface Signed {
  readonly content: Content;
  /** Nothing if there is no signature, or something that is none. */
  readonly proof: Proof | undefined;
}
/** One version of one record. */
export type Place = Pick<StoredRecord, 'id' | 'version'>;

const LABEL = 'sovereignfs/records/signature/v1|';
const SIGNATURE = /^[A-Za-z0-9_-]{86}$/;
const PUBLIC_KEY = /^[A-Za-z0-9_-]{43}$/;
/** A public key as it is written down: 32 bytes. */
export const isPublicKey = (value: unknown): value is string =>
  typeof value === 'string' && PUBLIC_KEY.test(value);

const signedText = (
  { app, book }: Pick<BookKeys, 'app' | 'book'>,
  { id, version }: Place,
  { by, epoch }: Omit<Proof, 'sig'>,
  content: Content,
): Bytes => utf8(LABEL + canonical([appName(app), book, id, version, epoch, by, content]));

/** Seals `content` with the writer's signature in it. */
export async function sealSigned(
  keys: BookKeys,
  place: Place,
  content: Content,
  { member: by, key }: Signer,
): Promise<{ record: StoredRecord; proof: Proof }> {
  if (content.s !== undefined) throw new NotARecord('`s` is where the signature goes');
  const { epoch } = keys;
  const text = signedText(keys, place, { by, epoch }, content);
  const sig = toBase64url(new Uint8Array(await crypto.subtle.sign('Ed25519', key, text)));
  const record = await sealRecord(keys, place, { ...content, s: { by, sig } });
  return { record, proof: { by, sig, epoch } };
}

/** What is inside, and who is said to have written it. **That is not checked here.** Throws `DoesNotOpen` as `openRecord` does. */
export async function openSigned(keys: BookKeys, record: StoredRecord): Promise<Signed> {
  const { s, ...content } = await openRecord(keys, record);
  return { content: content as Content, proof: proofOf(s, record.epoch) };
}

function proofOf(value: Json | undefined, epoch: unknown): Proof | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { by, sig } = value as { readonly [field: string]: Json | undefined };
  return typeof by === 'string' &&
    typeof sig === 'string' &&
    SIGNATURE.test(sig) &&
    typeof epoch === 'number'
    ? { by, sig, epoch }
    : undefined;
}

const imported = new Map<string, Promise<CryptoKey | undefined>>();
function publicKey(written: string): Promise<CryptoKey | undefined> {
  let key = imported.get(written);
  if (!key) {
    key = isPublicKey(written)
      ? crypto.subtle
          .importKey('raw', fromBase64url(written), 'Ed25519', false, ['verify'])
          .catch(() => undefined)
      : Promise.resolve(undefined);
    imported.set(written, key);
  }
  return key;
}

/** Whether one of these keys signed exactly this, as this version of this record. */
export async function isSignedBy(
  keys: Pick<BookKeys, 'app' | 'book'>,
  place: Place,
  { content, proof }: Signed,
  publicKeys: readonly string[],
): Promise<boolean> {
  if (!proof) return false;
  const text = signedText(keys, place, proof, content);
  for (const written of publicKeys) {
    const key = await publicKey(written);
    if (key && (await crypto.subtle.verify('Ed25519', key, fromBase64url(proof.sig), text)))
      return true;
  }
  return false;
}

/**
 * What a record was before somebody changed or deleted it. The server keeps only the newest version, so **one of these is written with every change, in the same
 * batch,** and is never changed itself. The version before is in it with its own signature, so nobody can put words in the mouth of whoever wrote that.
 *
 * Its id is random. One made from the record and the version would let any member take it first, and nobody could change that record any more.
 */
export const CHANGE = 'change';
export const changeOf = (of: string, version: number, at: string, was: Signed | undefined) => ({
  k: CHANGE,
  f: 1,
  at,
  of,
  version,
  ...(was?.proof ? { was: { ...was.proof, content: was.content } } : {}),
});

/** Whether a `change` was written over and no longer says what was before (`forget.ts`): it has nothing but what it is about. */
export const isEmptied = ({ k, f: _f, at: _at, of: _of, version: _version, ...rest }: Content) =>
  k === CHANGE && Object.keys(rest).length === 0;

/** The version before, out of a `change`. Whether its signature is good is not checked here. */
export function wasOf(change: Content): Signed | undefined {
  const { was } = change;
  if (typeof was !== 'object' || was === null || Array.isArray(was)) return undefined;
  const { content, epoch, ...said } = was as { readonly [field: string]: Json | undefined };
  const proof = proofOf(said, epoch);
  return proof && typeof content === 'object' && content !== null
    ? { content: content as Content, proof }
    : undefined;
}
