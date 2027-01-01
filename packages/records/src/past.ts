import { fromUtf8, utf8 } from './bytes.js';
import type { SealedNote } from './device.js';
import { newId } from './ids.js';
import type { BookKeys } from './keyring.js';
import type { Content } from './record.js';
import { DoesNotOpen, open, seal } from './seal.js';
import { appName, isCount, isUuid, type Target } from './shape.js';
import { CHANGE, isEmptied } from './sign.js';

/**
 * **Which stored records only say what another was before,** so that a book can open without opening those (`Signing.pastWhenAsked`). What kind a record is stands
 * inside its seal, so the device notes it when it has opened one.
 *
 * A note is the device's own and is never sent. It is sealed with the book's key, because one that anybody could write would hide a record without a word. **What
 * it says never stops being true:** it names one sealed version by its stamp, and that one is what it is for good. So a note that is lost, old or there twice does
 * no harm, and neither does a store written by a version of this package that knows nothing of notes: whatever has no note is opened, as before.
 */
export interface Past {
  /** The record it is about, and the version of that which it came with. */
  readonly of: string;
  readonly version: number;
}
export interface Noted extends Past {
  /** Of the `change` record itself (`stampOf`). */
  readonly stamp: string;
}

/** Records in one note. One is written only when it is full, so there are never many; that few more are opened each time costs little. */
export const IN_NOTE = 250;

/** No record has this name, since the id of one is a UUID. */
const target = ({ app, book }: BookKeys): Target => ({
  id: `${appName(app)}/${book}/past`,
  version: 1,
});

/**
 * What a record was changed from, if this is one that says so, and says it in a way `history` can use. One with a second version is none, unless that only
 * empties it in a book that `forgets`: what was before is written once, and the book has to say that somebody wrote other words over it.
 */
export function pastOf(
  place: { readonly version: number },
  content: Content,
  forgets = false,
): Past | undefined {
  const { k, of, version } = content;
  return k === CHANGE &&
    (place.version === 1 || (forgets && isEmptied(content))) &&
    isUuid(of) &&
    isCount(version)
    ? { of, version }
    : undefined;
}

export async function sealNote(
  keys: BookKeys,
  noted: readonly (readonly [string, Noted])[],
): Promise<SealedNote> {
  const key = keys.records.get(keys.epoch);
  if (!key) throw new TypeError('no key for the newest epoch');
  const text = JSON.stringify(
    noted.map(([id, { stamp, of, version }]) => [id, stamp, of, version]),
  );
  return { id: newId(), epoch: keys.epoch, body: await seal(key, target(keys), utf8(text)) };
}

/** `undefined` for one that this book did not write, or whose key is not here. */
export async function openNote(
  keys: BookKeys,
  { epoch, body }: SealedNote,
): Promise<[string, Noted][] | undefined> {
  const key = keys.records.get(epoch);
  if (!key) return undefined;
  try {
    const text = fromUtf8(await open(key, target(keys), body));
    // Only this device writes them, and only with the book's key, so what opens is well made.
    return (JSON.parse(text) as [string, string, string, number][]).map(
      ([id, stamp, of, version]) => [id, { stamp, of, version }],
    );
  } catch (error) {
    if (error instanceof DoesNotOpen) return undefined;
    throw error;
  }
}
