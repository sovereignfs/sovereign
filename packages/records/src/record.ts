import { type Bytes, fromUtf8, utf8 } from './bytes.js';
import type { BookKeys } from './keyring.js';
import { DoesNotOpen, open, seal } from './seal.js';
import { isCount, isUuid, LENGTH, MAX_SEALED_CONTENT, paddedSize, recordTarget } from './shape.js';

/**
 * A record: what the device writes and the server keeps without being able to read it. **Not yet reviewed by anybody outside.**
 *
 * Inside is JSON, with zeros after it up to a step, so that its size says little. A record opens only as itself: its book, its id, its version and, through
 * its key, its epoch are bound to it. A server that swaps two, or gives an old one a new number, makes something that does not open.
 */
export interface Content {
  /** Its kind. */
  readonly k: string;
  /** The format it was written in, from 1. */
  readonly f: number;
  /** When it was changed, by the device's clock: `2026-12-24T09:30:00.000Z`. */
  readonly at: string;
  readonly [field: string]: Json | undefined;
}
export type Json =
  | string
  | number
  | boolean
  | null
  | readonly Json[]
  | { readonly [field: string]: Json | undefined };

/** What the server is given, and gives back. */
export interface StoredRecord {
  readonly id: string;
  /** 1 for a new one, then one more at each change. */
  readonly version: number;
  readonly epoch: number;
  readonly body: Bytes;
}

/** The record cannot be written: it is too large, or is not what a record is. */
export class NotARecord extends Error {
  override name = 'NotARecord';
}

const INSTANT = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

export function isContent(value: unknown): value is Content {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const { k, f, at } = value as Record<string, unknown>;
  return (
    typeof k === 'string' &&
    /^[a-z]{1,32}$/.test(k) &&
    Number.isSafeInteger(f) &&
    (f as number) >= 1 &&
    typeof at === 'string' &&
    INSTANT.test(at) &&
    !Number.isNaN(Date.parse(at))
  );
}

/** Seals `content` as this version of this record, under the newest epoch. */
export async function sealRecord(
  keys: BookKeys,
  { id, version }: Pick<StoredRecord, 'id' | 'version'>,
  content: Content,
): Promise<StoredRecord> {
  if (!isUuid(id)) throw new NotARecord('an id is a UUID');
  if (!isCount(version)) throw new NotARecord('a version is a whole number from 1');
  if (!isContent(content)) throw new NotARecord('a record has a kind, a format and a time');
  const text = utf8(JSON.stringify(content));
  const size = paddedSize(text.length);
  if (size > MAX_SEALED_CONTENT) throw new NotARecord('too large');
  const padded = new Uint8Array(size);
  new DataView(padded.buffer).setUint32(0, text.length);
  padded.set(text, LENGTH);
  const key = keys.records.get(keys.epoch);
  if (!key) throw new TypeError('no key for the newest epoch');
  return {
    id,
    version,
    epoch: keys.epoch,
    body: await seal(key, recordTarget(keys.app, keys.book, id, version), padded),
  };
}

/** What is inside, if it is this record of this book. Throws `DoesNotOpen` for anything else, and never guesses. */
export async function openRecord(keys: BookKeys, record: StoredRecord): Promise<Content> {
  const key = keys.records.get(record.epoch);
  if (!key || !isUuid(record.id) || !isCount(record.version)) throw new DoesNotOpen();
  const padded = await open(
    key,
    recordTarget(keys.app, keys.book, record.id, record.version),
    record.body,
  );
  if (padded.length < LENGTH) throw new DoesNotOpen();
  const length = new DataView(padded.buffer, padded.byteOffset, LENGTH).getUint32(0);
  // Written by a device with the key, so this is a fault and not an attack. It is refused all the same.
  if (
    paddedSize(length) !== padded.length ||
    padded.subarray(LENGTH + length).some((byte) => byte !== 0)
  )
    throw new DoesNotOpen();
  let content: unknown;
  try {
    content = JSON.parse(fromUtf8(padded.subarray(LENGTH, LENGTH + length)));
  } catch {
    throw new DoesNotOpen();
  }
  if (!isContent(content)) throw new DoesNotOpen();
  return content;
}
