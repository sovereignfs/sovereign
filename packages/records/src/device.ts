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
}

const RECORDS = 'records';
const WAITING = 'waiting';
const UNSAVED = 'unsaved';
const KEPT = 'kept';
const ALL = [RECORDS, WAITING, UNSAVED, KEPT];

/** The end of a request, as a promise. */
const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => b[i] === byte);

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
   * Puts a change in the queue. `false`, and nothing is written, if a record is no longer at the version the change was made on: another tab was first, and
   * the change has to be made again on what is there now.
   */
  append(batch: Omit<WaitingBatch, 'n'>): Promise<boolean> {
    return this.run('readwrite', [RECORDS, WAITING], async (store) => {
      const waiting = (await done(store(WAITING).getAll())) as WaitingBatch[];
      for (const { id, version } of batch.records) {
        const held = (await done(store(RECORDS).get(id))) as StoredRecord | undefined;
        const last = waiting.flatMap(({ records }) => records).filter((each) => each.id === id);
        if (version !== Math.max(held?.version ?? 0, ...last.map((each) => each.version)) + 1)
          return false;
      }
      await done(store(WAITING).add(batch));
      return true;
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

  /** Puts another queue in the place of the one that was read. `false`, and nothing is written, if the queue is no longer that one. */
  requeue(
    read: readonly number[],
    queue: readonly Omit<WaitingBatch, 'n'>[],
    unsaved: readonly Omit<WaitingBatch, 'n'>[],
  ): Promise<boolean> {
    return this.run('readwrite', [WAITING, UNSAVED], async (store) => {
      const now = await done(store(WAITING).getAllKeys());
      if (now.length !== read.length || now.some((n, i) => n !== read[i])) return false;
      for (const n of read) await done(store(WAITING).delete(n));
      for (const { id, records } of queue) await done(store(WAITING).add({ id, records }));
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
