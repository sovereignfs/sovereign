import {
  type BookServer,
  type Epochs,
  NoSuchBook,
  ServerIsWrong,
  SignedOut,
  Unreachable,
} from './api.js';
import type { BookKeys } from './keyring.js';
import { settleQueue } from './conflict.js';
import type { WaitingBatch } from './device.js';
import { newId } from './ids.js';
import type { OpenBook } from './open.js';
import type { Signed } from './sign.js';
import type { StoredRecord } from './record.js';
import { LIMITS } from './shape.js';

/**
 * Brings the device and the server to the same book: what is waiting is sent first, then what is newer is read, until neither has anything the other has not.
 *
 * It is sent first because a batch may have been stored and its answer lost. Then the server says so. Read first, its own work would look like
 * somebody else's.
 */
export type SyncState =
  /** Both have the same. */
  | { readonly state: 'same' }
  /** Everything is kept on the device and sent another time. */
  | { readonly state: 'unreachable' | 'signed-out' | 'full' }
  /**
   * Somebody went, and the server takes nothing more under the keys this device has. Kept, and sent once the app has newer ones: `rekey` was not given, or
   * found none.
   */
  | { readonly state: 'stale'; readonly epochs: Epochs }
  /**
   * **The server is not what it was,** and nothing more is sent to it: `behind` if it has not all that this device has seen (a backup that was put back, also when
   * others have written since, or a lie), `differs` if it has another number of records than it gave, `gone` if it knows no such book, `wrong` if its answer is none.
   */
  | { readonly state: 'trouble'; readonly why: 'behind' | 'differs' | 'gone' | 'wrong' };

class Trouble extends Error {
  constructor(readonly why: 'behind' | 'differs') {
    super(why);
  }
}

/** As often as others can be faster in a row before it is left for the next time. */
const ROUNDS = 50;
/** For the JSON around a record. */
const AROUND = 200;

/**
 * **For a book of several people:** what to do when the server takes nothing more under the keys this device has. The app fetches its keyring again, or
 * makes the next epoch if nobody has, and gives the newer keys; or `undefined`, and the queue waits.
 */
export type Rekey = (epochs: Epochs) => Promise<BookKeys | undefined>;

export async function sync(
  book: OpenBook,
  server: BookServer,
  { rekey }: { rekey?: Rekey } = {},
): Promise<SyncState> {
  try {
    // Another tab may have been at it.
    await book.refresh();
    for (let round = 0; round < ROUNDS; round += 1) {
      if (book.waiting > 0) {
        const sent = await send(book, server);
        if (sent === 'full') {
          await read(book, server);
          return { state: 'full' };
        }
        if (typeof sent === 'object') {
          await read(book, server);
          const keys = rekey && (await rekey(sent.epochs));
          if (keys && (await book.useKeys(keys))) continue;
          return { state: 'stale', epochs: sent.epochs };
        }
        const { seq, count } = await read(book, server);
        await settle(book);
        if (book.waiting === 0) await compare(book, server, seq, count);
      } else {
        const { seq, count } = await read(book, server);
        await compare(book, server, seq, count);
      }
      // Records that do not open may be under an epoch made since: the newer keys are asked for, as when the server refuses old ones.
      if (rekey && book.broken.size > 0 && round < ROUNDS - 1) {
        const found = (await server.books()).find(({ id }) => id === book.keys.book);
        if (found?.epochs && found.epochs.newest > book.keys.epoch) {
          const keys = await rekey(found.epochs);
          if (keys && (await book.useKeys(keys))) continue;
        }
      }
      if (book.waiting === 0) return { state: 'same' };
    }
    return { state: 'unreachable' };
  } catch (error) {
    return asState(error);
  }
}

/** What an error of asking the server means for the book. Any other is thrown on. */
export function asState(error: unknown): SyncState {
  if (error instanceof Unreachable) return { state: 'unreachable' };
  if (error instanceof SignedOut) return { state: 'signed-out' };
  if (error instanceof Trouble) return { state: 'trouble', why: error.why };
  if (error instanceof NoSuchBook) return { state: 'trouble', why: 'gone' };
  if (error instanceof ServerIsWrong) return { state: 'trouble', why: 'wrong' };
  throw error;
}

/** The first of the queue, as many as one request holds. */
function oneRequest(waiting: readonly WaitingBatch[]): WaitingBatch[] {
  const some: WaitingBatch[] = [];
  let size = 0;
  for (const batch of waiting) {
    size += batch.records.reduce((sum, { body }) => sum + (body.length * 4) / 3 + AROUND, AROUND);
    if (some.length === LIMITS.batchesInRequest || (some.length > 0 && size > LIMITS.request))
      break;
    some.push(batch);
  }
  return some;
}

/** Sends the queue, as much of it as one request takes. */
async function send(
  book: OpenBook,
  server: BookServer,
): Promise<'some' | 'conflict' | 'full' | { epochs: Epochs }> {
  const { batches: some, seen } = await book.device.toSend(oneRequest);
  if (some.length === 0) return 'some';
  const results = await server.send(book.keys.book, some, seen);
  const ids = new Set<string>();
  let last: 'some' | 'conflict' | 'full' | { epochs: Epochs } = 'some';
  for (const [i, { state, missing, epochs, seen: now }] of results.entries()) {
    const batch = some[i];
    if (!batch) break;
    if (state === 'stored' || state === 'already') {
      // Only what follows on something the server knew: otherwise reading has to find out first.
      await book.device.settle(batch.n, seen && now);
      for (const { id } of batch.records) ids.add(id);
    } else if (state === 'unseen') {
      // Reading says why, or puts it right.
      last = 'conflict';
    } else if (state === 'stale') {
      if (!epochs) throw new ServerIsWrong('epochs');
      // Newer than this device knows is the only reason to stop; anything else is a server that is wrong.
      if (epochs.newest < book.keys.epoch) throw new ServerIsWrong('epochs');
      last = { epochs };
    } else {
      last = state;
      // It has lost a record this device got from it.
      if (missing.some((id) => book.held(id))) throw new Trouble('behind');
    }
  }
  await book.refresh(ids);
  book.tell([...ids]);
  return last;
}

/**
 * Reads all that is newer, from a server that is still the one this device knew.
 *
 * **Where that cannot be told, everything is read once more:** the device has seen nothing with a mark yet, or something so old that the server forgot it. A
 * record that is older there, or another one with the same number, is found by that, and so is one that is gone.
 */
async function read(
  book: OpenBook,
  server: BookServer,
  from?: number,
): Promise<{ seq: number; count: number }> {
  const { seq: known, seen } = await book.device.read([]);
  const fresh = !seen && known === 0 && (await book.device.count()) === 0;
  let after = from ?? known;
  let unsure = false;
  for (;;) {
    const page = await server.read(book.keys.book, after, seen);
    if (page.seq < known || page.seen === 'other') throw new Trouble('behind');
    if (!unsure && page.mark && !fresh && page.seen !== 'known') {
      unsure = true;
      if (after > 0) {
        after = 0;
        continue;
      }
    }
    const newest = page.mark ? { seq: page.seq, mark: page.mark } : undefined;
    const wrong = await book.device.merge(page.records, page.next, unsure ? undefined : newest);
    if (wrong.length > 0) throw new Trouble('behind');
    if (page.records.length > 0) {
      const ids = page.records.map(({ id }) => id);
      await book.refresh(ids);
      book.tell(ids);
    }
    if (!page.more) {
      if (unsure) {
        if ((await book.device.count()) !== page.count) throw new Trouble('differs');
        await book.device.merge([], page.next, newest);
      }
      return { seq: page.seq, count: page.count };
    }
    after = page.next;
  }
}

/** A device that holds another number of records than the server says reads everything once more, and says so if that does not explain it. */
async function compare(book: OpenBook, server: BookServer, seq: number, count: number) {
  if ((await book.device.count()) === count) return;
  const again = await read(book, server, 0);
  if ((await book.device.count()) === again.count) return;
  // Somebody wrote in between: the next round looks again.
  if (again.seq !== seq) return;
  throw new Trouble('differs');
}

/** Puts the queue right after something newer came. */
async function settle(book: OpenBook): Promise<void> {
  for (;;) {
    const before = book.queued();
    const { changed, queue, unsaved } = settleQueue(
      book.held,
      before,
      book.check,
      newId,
      book.join,
    );
    if (!changed) return;
    const { waiting } = await book.device.read([]);
    const asTheyWere = (id: string) => waiting.find((batch) => batch.id === id)?.records;
    // One after another: in a signed book each says what was there before it.
    const past = new Map<string, Signed>();
    const sealed: { id: string; records: readonly StoredRecord[] }[] = [];
    for (const { id, records } of queue) {
      const old = before.find((batch) => batch.id === id);
      const stored = id && old && book.follows(old.records, past) ? asTheyWere(id) : undefined;
      if (id && stored) {
        for (const each of old?.records ?? []) past.set(each.id, each);
        sealed.push({ id, records: stored });
      } else sealed.push({ id: newId(), records: await book.seal(records, past) });
    }
    const done = await book.device.requeue(
      before.map(({ n }) => n),
      sealed,
      unsaved.map(({ id }) => ({ id, records: asTheyWere(id) ?? [] })),
    );
    const ids = [...before, ...queue].flatMap(({ records }) => records.map(({ id }) => id));
    await book.refresh(ids);
    book.tell(ids);
    if (done) return;
  }
}
