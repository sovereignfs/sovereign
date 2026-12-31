import type { Bytes } from './bytes.js';
import type { StoredRecord } from './record.js';
import type { Seen } from './shape.js';

/**
 * The book on this device, in IndexedDB: the records as the server has them, still sealed; what was changed here and not sent yet; and how far the device has
 * read. **Nothing a person wrote is readable in it** without the key, and the key kept beside it is one that no script can read out, only use.
 *
 * Everything that must not come apart is one transaction, because a phone may end the app between any two lines.
 */
export interface Kept {
  readonly person: { readonly id: string; readonly name: string; readonly email: string };
  /** The person's own key, so that the book opens without the server. Signing out deletes it. */
  readonly appKey: CryptoKey;
  readonly book: string;
  readonly keyring: string;
  /** The last batch of the server's that was read. */
  readonly seq: number;
  /**
   * The newest batch the server told of, which may be further than was read. The app leaves it alone: it is not there until the book was synced with a server
   * that has marks, and then everything is read once to be sure of it.
   */
  readonly seen?: Seen;
  /**
   * For a book of several people: the member and key whose word the book's keys start from, as this device first learned it. Kept here, because any member could
   * write something else into the book.
   */
  readonly anchor?: { readonly member: string; readonly key: string };
}

export interface WaitingBatch {
  /** Its place in the queue. */
  readonly n: number;
  readonly id: string;
  readonly records: readonly StoredRecord[];
  /**
   * **Certainly never sent,** so another may still take its place. It goes, on the disk, before a request with the batch leaves (`toSend`). Whatever has no such
   * mark was perhaps sent, and stays as it is: also every batch from before 0.7.0, and one that was put right (`requeue`).
   */
  readonly unsent?: true;
}

/** What this device noted for itself of the records it has (`past.ts`), sealed. */
export interface SealedNote {
  readonly id: string;
  readonly epoch: number;
  readonly body: Bytes;
}

/** What a change was made on, for `append` to see whether that still stands. */
export interface MadeOn {
  /** The stamp (`stampOf`) of the newest version of each record that was there. A record that was not there has none. */
  readonly stamps: ReadonlyMap<string, string>;
  /** The batch whose place this one takes, with the versions it had. */
  readonly instead?: number | undefined;
}

const RECORDS = 'records';
const WAITING = 'waiting';
const UNSAVED = 'unsaved';
const KEPT = 'kept';
/** Notes are beside `KEPT`, under names that start with this: a store of their own would need a new version of the database, which older apps could not open. */
const NOTE = 'note/';
const ALL = [RECORDS, WAITING, UNSAVED, KEPT];

/** The end of a request, as a promise. */
const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => b[i] === byte);

/** What tells one sealed record from another without opening it: the end of it, which nobody can make the same. */
export const stampOf = ({ version, body }: StoredRecord) => `${version}:${body.slice(-16).join()}`;

export class Device {
  private constructor(private readonly db: IDBDatabase) {}

  /**
   * The store of that name. **Each person has one of their own,** and so has each book, so the name holds both the app and the person: signing in as somebody
   * else on a shared computer then loses nothing that was not sent. A name that was used once is never changed, or what is in it is not found again.
   */
  static async open(name: string): Promise<Device> {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(RECORDS, { keyPath: 'id' });
      db.createObjectStore(WAITING, { keyPath: 'n', autoIncrement: true });
      db.createObjectStore(UNSAVED, { keyPath: 'n', autoIncrement: true });
      db.createObjectStore(KEPT);
    };
    const db = await done(request);
    // A newer version of the app in another tab may need to change the store: this one lets go of it.
    db.onversionchange = () => db.close();
    return new Device(db);
  }

  /** Runs `work` in one transaction and answers when it is on the disk. `work` may only wait for requests of the transaction. An error undoes all of it. */
  private async run<T>(
    mode: IDBTransactionMode,
    names: readonly string[],
    work: (store: (name: string) => IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const tx = this.db.transaction(names, mode, { durability: 'strict' });
    const ended = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('undone'));
    });
    // Looked at below; a failure of `work` comes first and must not leave this one unhandled.
    ended.catch(() => undefined);
    let result: T;
    try {
      result = await work((name) => tx.objectStore(name));
    } catch (error) {
      try {
        tx.abort();
      } catch {
        // It had ended by itself.
      }
      throw error;
    }
    await ended;
    return result;
  }

  kept(): Promise<Kept | undefined> {
    return this.run('readonly', [KEPT], (store) => done(store(KEPT).get(KEPT)));
  }

  async keep(kept: Kept): Promise<void> {
    await this.run('readwrite', [KEPT], (store) => done(store(KEPT).put(kept, KEPT)));
  }

  /** The notes there are, always in the same order. */
  notes(): Promise<SealedNote[]> {
    return this.run('readonly', [KEPT], async (store) => {
      const names = (await done(store(KEPT).getAllKeys())).filter(
        (name) => typeof name === 'string' && name.startsWith(NOTE),
      );
      return Promise.all(names.map((name) => done(store(KEPT).get(name)))) as Promise<SealedNote[]>;
    });
  }

  /** Adds notes on this book, and drops some by their ids. Nothing is written if the store was emptied or holds another book by now. */
  async note(
    book: string,
    add: readonly SealedNote[],
    drop: readonly string[] = [],
  ): Promise<void> {
    await this.run('readwrite', [KEPT], async (store) => {
      const kept = (await done(store(KEPT).get(KEPT))) as Kept | undefined;
      if (kept?.book !== book) return;
      for (const id of drop) await done(store(KEPT).delete(NOTE + id));
      for (const each of add) await done(store(KEPT).put(each, NOTE + each.id));
    });
  }

  /** Everything, as of one moment; or of the records only these. */
  read(ids?: Iterable<string>): Promise<{
    seq: number;
    seen?: Seen;
    records: StoredRecord[];
    waiting: WaitingBatch[];
    unsaved: number;
  }> {
    return this.run('readonly', ALL, async (store) => {
      const records = ids
        ? Promise.all([...ids].map((id) => done(store(RECORDS).get(id))))
        : done(store(RECORDS).getAll());
      const [found, waiting, unsaved, kept] = await Promise.all([
        records,
        done(store(WAITING).getAll()),
        done(store(UNSAVED).count()),
        done(store(KEPT).get(KEPT)) as Promise<Kept | undefined>,
      ]);
      return {
        seq: kept?.seq ?? 0,
        ...(kept?.seen ? { seen: kept.seen } : {}),
        records: found.filter(Boolean),
        waiting,
        unsaved,
      };
    });
  }

  count(): Promise<number> {
    return this.run('readonly', [RECORDS], (store) => done(store(RECORDS).count()));
  }

  /**
   * Puts a change in the queue. `false`, and nothing is written, if a record is no longer as it was when the change was made: another tab was first, and the
   * change has to be made again on what is there now. **The version alone does not say that,** since a batch that takes another's place has the same ones: `on`
   * says what the change was made on.
   *
   * With `on.instead` it takes the place of that batch, if it is still the newest and was never sent. It gets a number of its own, so that nobody who read the
   * queue before takes the one for the other.
   */
  append(batch: Omit<WaitingBatch, 'n'>, on?: MadeOn): Promise<boolean> {
    return this.run('readwrite', [RECORDS, WAITING], async (store) => {
      const waiting = (await done(store(WAITING).getAll())) as WaitingBatch[];
      if (on?.instead !== undefined) {
        const newest = waiting.at(-1);
        if (newest?.n !== on.instead || !newest.unsent) return false;
        await done(store(WAITING).delete(newest.n));
        await done(store(WAITING).add(batch));
        return true;
      }
      for (const { id, version } of batch.records) {
        const held = (await done(store(RECORDS).get(id))) as StoredRecord | undefined;
        const mine = waiting.flatMap(({ records }) => records).filter((each) => each.id === id);
        if (version !== Math.max(held?.version ?? 0, ...mine.map((each) => each.version)) + 1)
          return false;
        const head = mine.at(-1) ?? held;
        if (on && on.stamps.get(id) !== (head && stampOf(head))) return false;
      }
      await done(store(WAITING).add(batch));
      return true;
    });
  }

  /**
   * The first of the queue, as many as `pick` takes, to be sent now, and what was seen of the server. **When this resolves they are marked on the disk as perhaps
   * sent,** so nothing takes their place any more, in no tab and not after a restart: a request can arrive and its answer be lost.
   */
  toSend(
    pick: (waiting: readonly WaitingBatch[]) => readonly WaitingBatch[],
  ): Promise<{ batches: readonly WaitingBatch[]; seen?: Seen }> {
    return this.run('readwrite', [WAITING, KEPT], async (store) => {
      const batches = pick(await done(store(WAITING).getAll()));
      for (const { unsent, ...batch } of batches) if (unsent) await done(store(WAITING).put(batch));
      const kept = (await done(store(KEPT).get(KEPT))) as Kept | undefined;
      return { batches, ...(kept?.seen ? { seen: kept.seen } : {}) };
    });
  }

  /**
   * Takes what the server sent, how far that was, and the newest batch it told of, once the server is known to be the same one. **It never goes back:** a record
   * older than the one here, or another one with the same number, is not taken, and is given back for somebody to be told.
   */
  merge(records: readonly StoredRecord[], next?: number, seen?: Seen): Promise<string[]> {
    return this.run('readwrite', [RECORDS, KEPT], async (store) => {
      const wrong: string[] = [];
      // All asked for at once: one after another takes several times as long.
      await Promise.all(
        records.map(async (record) => {
          const held = (await done(store(RECORDS).get(record.id))) as StoredRecord | undefined;
          if (!held || record.version > held.version) await done(store(RECORDS).put(record));
          else if (record.version < held.version || !sameBytes(record.body, held.body))
            wrong.push(record.id);
        }),
      );
      if (next !== undefined && wrong.length === 0) await this.raise(store(KEPT), next, seen);
      return wrong;
    });
  }

  private async raise(store: IDBObjectStore, seq: number, seen?: Seen): Promise<void> {
    const kept = (await done(store.get(KEPT))) as Kept | undefined;
    if (!kept) return;
    const newer = seen && seen.seq > (kept.seen?.seq ?? 0) ? { seen } : undefined;
    if (seq > kept.seq || newer)
      await done(store.put({ ...kept, seq: Math.max(seq, kept.seq), ...newer }, KEPT));
  }

  /** The server stored a batch, as `seen` if it says so: it leaves the queue, and its records are the server's now. */
  async settle(n: number, seen?: Seen): Promise<void> {
    await this.run('readwrite', [RECORDS, WAITING, KEPT], async (store) => {
      const batch = (await done(store(WAITING).get(n))) as WaitingBatch | undefined;
      for (const record of batch?.records ?? []) {
        const held = (await done(store(RECORDS).get(record.id))) as StoredRecord | undefined;
        if (!held || record.version > held.version) await done(store(RECORDS).put(record));
      }
      await done(store(WAITING).delete(n));
      if (seen) await this.raise(store(KEPT), 0, seen);
    });
  }

  /**
   * Puts another queue in the place of the one that was read. `false`, and nothing is written, if the queue is no longer that one. A batch that stays as it was,
   * by its id, stays unsent if it was. One that was made anew counts as sent, since what it was made from may have been.
   */
  requeue(
    read: readonly number[],
    queue: readonly Omit<WaitingBatch, 'n'>[],
    unsaved: readonly Omit<WaitingBatch, 'n'>[],
  ): Promise<boolean> {
    return this.run('readwrite', [WAITING, UNSAVED], async (store) => {
      const now = (await done(store(WAITING).getAll())) as WaitingBatch[];
      if (now.length !== read.length || now.some(({ n }, i) => n !== read[i])) return false;
      const unsent = new Set(now.filter((batch) => batch.unsent).map(({ id }) => id));
      for (const n of read) await done(store(WAITING).delete(n));
      for (const { id, records } of queue)
        await done(
          store(WAITING).add({ id, records, ...(unsent.has(id) ? { unsent: true } : {}) }),
        );
      for (const { id, records } of unsaved) await done(store(UNSAVED).add({ id, records }));
      return true;
    });
  }

  /** What could not be saved, for the person to look at. */
  unsaved(): Promise<WaitingBatch[]> {
    return this.run('readonly', [UNSAVED], (store) => done(store(UNSAVED).getAll()));
  }
  async forgetUnsaved(n: number): Promise<void> {
    await this.run('readwrite', [UNSAVED], (store) => done(store(UNSAVED).delete(n)));
  }

  /** Puts another book in the place of the one here: nothing is the server's yet, and all of it is in the queue. Whole or not at all. */
  async replace(kept: Kept, queue: readonly Omit<WaitingBatch, 'n'>[]): Promise<void> {
    await this.run('readwrite', ALL, async (store) => {
      for (const name of ALL) await done(store(name).clear());
      // What was seen was seen of the book before.
      await done(store(KEPT).put({ ...kept, seen: undefined }, KEPT));
      for (const batch of queue) await done(store(WAITING).add(batch));
    });
  }

  /** Empties it, the key too. Emptied and not deleted, because a browser puts off deleting a store that another tab has open. */
  async clear(): Promise<void> {
    await this.run('readwrite', ALL, async (store) => {
      for (const name of ALL) await done(store(name).clear());
    });
  }

  close(): void {
    this.db.close();
  }
}
