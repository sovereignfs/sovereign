import { type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { markOf, type Recognised, type Seen } from '../shape.js';

/**
 * The app's database, as much of it as is needed here. The app opens it, makes the tables and says how a statement is run. **The statements are standard SQL,**
 * for SQLite and PostgreSQL alike, with `body` as a `Uint8Array` when it is read.
 */
export interface RecordsDatabase {
  readonly tables: {
    /** `id`, and the numbers `seq`, `records` and `bytes`. */
    readonly books: SQLWrapper;
    /** `book_id`, `person_id` and `keyring`; one row for each book and person. */
    readonly members: SQLWrapper;
    /** `book_id`, `record_id`, `version`, `epoch`, `seq` and `body`; one row for each book and record. */
    readonly records: SQLWrapper;
    /** `book_id`, `batch_id`, `seq` and `stored_at`; one row for each book and batch. */
    readonly batches: SQLWrapper;
    /**
     * `book_id` and the numbers `newest` and `closed`, at most one row for each book, which has none until somebody leaves it. **Only for books of several
     * people:** without it no epoch is ever closed, and every epoch is taken.
     */
    readonly epochs?: SQLWrapper;
  };
  all<T>(query: SQL): Promise<T[]>;
  run(query: SQL): Promise<void>;
  /** All of `work` or, if it throws, nothing of it. */
  transaction<T>(work: (tx: RecordsDatabase) => Promise<T>): Promise<T>;
  /** `work` only reads, and everything it reads is as of one moment. */
  snapshot<T>(work: (tx: RecordsDatabase) => Promise<T>): Promise<T>;
}

/**
 * What the server keeps of a book: sealed records, in the order they came. **It checks shape, size, order and membership and nothing else,** because it cannot
 * read what is inside.
 *
 * Every statement on a book names the person as well, and nobody else's book is told apart from one that does not exist.
 */
export interface SealedRecord {
  readonly id: string;
  readonly version: number;
  readonly epoch: number;
  readonly body: Uint8Array;
}

/** Records that belong together, stored whole or not at all. */
export interface Batch {
  readonly id: string;
  readonly records: readonly SealedRecord[];
}

export interface Book {
  readonly id: string;
  readonly keyring: string;
  /** The number of the last batch, and how many records there are. */
  readonly seq: number;
  readonly count: number;
  /** Where the app keeps epochs: the newest there is, and the last that was closed, under which nothing more is taken. */
  readonly epochs?: Epochs;
}

export interface Epochs {
  readonly newest: number;
  readonly closed: number;
}

export type Stored =
  | { readonly state: 'stored' | 'already'; readonly seq: number; readonly mark: string }
  /** What the server holds instead. A record it was asked to change and does not have is `missing`. */
  | {
      readonly state: 'conflict';
      readonly standing: readonly SealedRecord[];
      readonly missing: readonly string[];
    }
  | { readonly state: 'full' }
  /** A record is under an epoch that was closed, or one that is not there yet: the device needs the newest keys, or has to make them. */
  | { readonly state: 'stale'; readonly epochs: Epochs }
  /** The device has seen a batch that is not known here. Nothing is taken from it until it has read, and found out why. */
  | { readonly state: 'unseen' };

export interface Page {
  readonly records: readonly SealedRecord[];
  /** Ask for what is newer than this next. */
  readonly next: number;
  readonly more: boolean;
  readonly seq: number;
  readonly count: number;
  /** The mark of the batch `seq`, or `null` in a book that has none. */
  readonly mark: string | null;
  /** Whether what the device has seen is known here, if it said what that is. */
  readonly seen?: Recognised;
}

/** Against misuse, and far above ordinary use: eleven years of entries are about 13 MB. */
export interface BookLimits {
  readonly records: number;
  readonly bytes: number;
}
export const BOOK_LIMITS: BookLimits = { records: 200_000, bytes: 200 * 1024 * 1024 };

/** How long a batch is known to have been stored. A device that sends it again later is told what stands, and finds its own change there. */
const REMEMBERED_MS = 90 * 24 * 60 * 60 * 1000;

/** A page ends after the batch with which it reaches either. */
const PAGE = { records: 500, bytes: 2 * 1024 * 1024 };
/** Rows in one statement, and bytes: every database has a most of both. */
const CHUNK = { records: 50, bytes: 512 * 1024 };

const first = async <T>(database: RecordsDatabase, query: SQL): Promise<T | undefined> =>
  (await database.all<T>(query))[0];

/** Undoes the transaction it is thrown in, and carries the answer out. It never leaves this file. */
class Undo<T> extends Error {
  constructor(readonly answer: T) {
    super('undone');
  }
}
async function undoable<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Undo) return error.answer as T;
    throw error;
  }
}

const mine = (database: RecordsDatabase, person: string, book: SQL) => {
  const { members } = database.tables;
  return sql`EXISTS (SELECT 1 FROM ${members} AS m WHERE m.book_id = ${book} AND m.person_id = ${person})`;
};

export async function booksOf(database: RecordsDatabase, person: string): Promise<Book[]> {
  const { books, members, epochs } = database.tables;
  if (!epochs)
    return database.all<Book>(
      sql`SELECT b.id AS id, m.keyring AS keyring, b.seq AS seq, b.records AS count
          FROM ${members} AS m JOIN ${books} AS b ON b.id = m.book_id WHERE m.person_id = ${person}`,
    );
  const rows = await database.all<
    Omit<Book, 'epochs'> & { newest: number | null; closed: number | null }
  >(
    sql`SELECT b.id AS id, m.keyring AS keyring, b.seq AS seq, b.records AS count, e.newest AS newest, e.closed AS closed
        FROM ${members} AS m JOIN ${books} AS b ON b.id = m.book_id LEFT JOIN ${epochs} AS e ON e.book_id = b.id
        WHERE m.person_id = ${person}`,
  );
  return rows.map(({ newest, closed, ...book }) => ({
    ...book,
    epochs: { newest: newest ?? 1, closed: closed ?? 0 },
  }));
}

/** Everybody who is in a book, for telling them that something is new. */
export async function peopleIn(database: RecordsDatabase, book: string): Promise<string[]> {
  const { members } = database.tables;
  const rows = await database.all<{ person: string }>(
    sql`SELECT person_id AS person FROM ${members} WHERE book_id = ${book}`,
  );
  return rows.map(({ person }) => person);
}

/** A book's epochs, as of now in a transaction: the first, and none closed, until somebody leaves. */
async function epochsIn(database: RecordsDatabase, book: string): Promise<Epochs | undefined> {
  const { epochs } = database.tables;
  if (!epochs) return undefined;
  const row = await first<Epochs>(
    database,
    sql`SELECT newest, closed FROM ${epochs} WHERE book_id = ${book}`,
  );
  return row ?? { newest: 1, closed: 0 };
}

/**
 * **Somebody went:** nothing more is taken under the epochs there are, until a member who stays makes the next. The app calls it in the transaction in which
 * the person goes, so that no record can come between.
 */
export async function closeEpoch(database: RecordsDatabase, book: string): Promise<void> {
  const { epochs } = database.tables;
  if (!epochs) throw new TypeError('epochs are kept only where the app has a table for them');
  // Two statements and no upsert, which names its own row differently in each dialect.
  await database.run(
    sql`INSERT INTO ${epochs} (book_id, newest, closed) VALUES (${book}, 1, 0) ON CONFLICT (book_id) DO NOTHING`,
  );
  await database.run(sql`UPDATE ${epochs} SET closed = newest WHERE book_id = ${book}`);
}

export type Raised =
  | { readonly state: 'raised' | 'already'; readonly epochs: Epochs }
  /** No epoch is closed: there is nothing to make. */
  | { readonly state: 'not_closed'; readonly epochs: Epochs }
  /** The keyrings are not for exactly the people in the book. */
  | { readonly state: 'members' };

/**
 * **The next epoch,** made by a device of somebody in the book after somebody went: its keyring for each person in it, handed to them or locked by the one
 * making it. The first stands; one that comes after it is `already`, and that device fetches its keyring again. **Exactly the people in the book** must have
 * one, or nothing changes. `undefined` if the book is not this person's.
 */
export async function raiseEpoch(
  database: RecordsDatabase,
  person: string,
  book: string,
  epoch: number,
  keyrings: readonly { readonly person: string; readonly keyring: string }[],
): Promise<Raised | undefined> {
  const { books, members, epochs } = database.tables;
  if (!epochs) throw new TypeError('epochs are kept only where the app has a table for them');
  return undoable<Raised | undefined>(() =>
    database.transaction(async (tx) => {
      // Locks the book, as a batch does: no record and nobody can come or go in between.
      const locked = await first(
        tx,
        sql`UPDATE ${books} SET seq = seq WHERE id = ${book} AND ${mine(tx, person, sql`${book}`)} RETURNING id`,
      );
      if (!locked) throw new Undo(undefined);
      const now = (await epochsIn(tx, book)) as Epochs;
      if (epoch <= now.newest) throw new Undo<Raised>({ state: 'already', epochs: now });
      if (now.closed < now.newest || epoch !== now.newest + 1)
        throw new Undo<Raised>({ state: 'not_closed', epochs: now });
      const people = (
        await tx.all<{ person: string }>(
          sql`SELECT person_id AS person FROM ${members} WHERE book_id = ${book}`,
        )
      ).map((row) => row.person);
      const given = new Set(keyrings.map((each) => each.person));
      if (
        given.size !== keyrings.length ||
        given.size !== people.length ||
        !people.every((p) => given.has(p))
      )
        throw new Undo<Raised>({ state: 'members' });
      for (const each of keyrings)
        await tx.run(
          sql`UPDATE ${members} SET keyring = ${each.keyring} WHERE book_id = ${book} AND person_id = ${each.person}`,
        );
      await tx.run(
        sql`INSERT INTO ${epochs} (book_id, newest, closed) VALUES (${book}, ${epoch}, ${now.closed})
            ON CONFLICT (book_id) DO UPDATE SET newest = ${epoch}`,
      );
      return { state: 'raised', epochs: { newest: epoch, closed: now.closed } };
    }),
  );
}

/**
 * A person puts their own keyring in the place of the one they have: one handed to them, now locked by themselves. **It must hold the newest epoch,** as the
 * device says, or a keyring opened before a new epoch was made would take its place. `undefined` if the book is not this person's.
 */
export async function setOwnKeyring(
  database: RecordsDatabase,
  person: string,
  book: string,
  keyring: string,
  epoch: number,
): Promise<'done' | 'stale' | undefined> {
  const { books, members } = database.tables;
  return undoable<'done' | 'stale' | undefined>(() =>
    database.transaction(async (tx) => {
      const locked = await first(
        tx,
        sql`UPDATE ${books} SET seq = seq WHERE id = ${book} AND ${mine(tx, person, sql`${book}`)} RETURNING id`,
      );
      if (!locked) throw new Undo(undefined);
      const now = await epochsIn(tx, book);
      if ((now?.newest ?? 1) !== epoch) throw new Undo<'stale'>('stale');
      await tx.run(
        sql`UPDATE ${members} SET keyring = ${keyring} WHERE book_id = ${book} AND person_id = ${person}`,
      );
      return 'done' as const;
    }),
  );
}

/**
 * Makes a book. If it is theirs already, because the answer was lost the first time, it is answered with as it is. `undefined` if the id is somebody else's.
 *
 * With `onePerPerson`, whoever has a book is answered with that one: two devices that start at once end up with the same one, and the same keys. The app's
 * table must then refuse a second row of `members` for a person, since two may ask at the same moment.
 *
 * **The book is made before anybody belongs to it,** and an id that exists ends it there. The other way round, naming somebody else's book would be a way
 * into it.
 */
export async function makeBook(
  database: RecordsDatabase,
  person: string,
  { id, keyring }: Pick<Book, 'id' | 'keyring'>,
  { onePerPerson }: { readonly onePerPerson: boolean },
): Promise<{ made: boolean; book: Book } | undefined> {
  const { books, members } = database.tables;
  const theirs = async () => {
    const all = await booksOf(database, person);
    return onePerPerson ? all[0] : all.find((book) => book.id === id);
  };
  const had = await theirs();
  if (had) return { made: false, book: had };
  const made = await undoable(() =>
    database.transaction(async (tx) => {
      const book = await first(
        tx,
        sql`INSERT INTO ${books} (id, seq, records, bytes) VALUES (${id}, 0, 0, 0) ON CONFLICT DO NOTHING RETURNING id`,
      );
      if (!book) throw new Undo(false);
      const member = await first(
        tx,
        sql`INSERT INTO ${members} (book_id, person_id, keyring) VALUES (${id}, ${person}, ${keyring}) ON CONFLICT DO NOTHING RETURNING book_id`,
      );
      if (!member) throw new Undo(false);
      return true;
    }),
  );
  const book = await theirs();
  return book ? { made, book } : undefined;
}

/** Puts a new book in the place of one that never had anything in it. `undefined`, and nothing changed, if it had, is not theirs, or the id is taken. */
export async function replaceBook(
  database: RecordsDatabase,
  person: string,
  { id, keyring }: Pick<Book, 'id' | 'keyring'>,
  instead: string,
): Promise<Book | undefined> {
  const { books, members } = database.tables;
  return undoable<Book | undefined>(() =>
    database.transaction(async (tx) => {
      // A batch that arrives now locks the same row: it is there before this looks, or finds no book after it.
      const gone = await first(
        tx,
        sql`DELETE FROM ${books} WHERE id = ${instead} AND seq = 0 AND ${mine(tx, person, sql`${instead}`)} RETURNING id`,
      );
      if (!gone) throw new Undo(undefined);
      await tx.run(sql`DELETE FROM ${members} WHERE book_id = ${instead}`);
      const made = await first(
        tx,
        sql`INSERT INTO ${books} (id, seq, records, bytes) VALUES (${id}, 0, 0, 0) ON CONFLICT DO NOTHING RETURNING id`,
      );
      if (!made) throw new Undo(undefined);
      await tx.run(
        sql`INSERT INTO ${members} (book_id, person_id, keyring) VALUES (${id}, ${person}, ${keyring})`,
      );
      return { id, keyring, seq: 0, count: 0 };
    }),
  );
}

async function markAt(
  database: RecordsDatabase,
  book: string,
  seq: number,
): Promise<string | undefined> {
  const { batches } = database.tables;
  const row = await first<{ id: string; at: number }>(
    database,
    sql`SELECT batch_id AS id, stored_at AS at FROM ${batches} WHERE book_id = ${book} AND seq = ${seq}`,
  );
  return row && markOf(row.id, row.at);
}

/** Whether the batch a device has seen is one of this book's, whose newest is `newest`. */
async function recognise(
  database: RecordsDatabase,
  book: string,
  newest: number,
  seen: Seen,
): Promise<Recognised> {
  if (seen.seq > newest) return 'other';
  const mark = await markAt(database, book, seen.seq);
  if (mark) return mark === seen.mark ? 'known' : 'other';
  // The newest is always remembered. Where somebody took even that away there is nothing to go by, and a device must not wait for it for ever.
  return (await markAt(database, book, newest)) ? 'forgotten' : 'known';
}

/**
 * Stores a batch, whole or not at all. `undefined` if the book is not this person's. With `seen`, what the device has seen, only if that is known here: it is
 * looked at in the same transaction, and before anything else.
 */
export async function storeBatch(
  database: RecordsDatabase,
  person: string,
  book: string,
  batch: Batch,
  {
    limits = BOOK_LIMITS,
    now = Date.now(),
    seen: shown,
  }: { limits?: BookLimits; now?: number; seen?: Seen | undefined } = {},
): Promise<Stored | undefined> {
  const { books, records, batches } = database.tables;
  return undoable<Stored | undefined>(() =>
    database.transaction(async (tx) => {
      // First, because it locks the book's row: what is read after it cannot change before this ends, and batches take their turn.
      const raised = await first<{ seq: number; records: number; bytes: number }>(
        tx,
        sql`UPDATE ${books} SET seq = seq + 1 WHERE id = ${book} AND ${mine(tx, person, sql`${book}`)} RETURNING seq, records, bytes`,
      );
      if (!raised) throw new Undo(undefined);
      if (shown && (await recognise(tx, book, raised.seq - 1, shown)) !== 'known')
        throw new Undo<Stored>({ state: 'unseen' });

      const seen = await first<{ seq: number; at: number }>(
        tx,
        sql`SELECT seq, stored_at AS at FROM ${batches} WHERE book_id = ${book} AND batch_id = ${batch.id}`,
      );
      if (seen)
        throw new Undo<Stored>({
          state: 'already',
          seq: seen.seq,
          mark: await markOf(batch.id, seen.at),
        });
      // After that, so that a batch stored before somebody went, and sent again, is told so.
      const epochs = await epochsIn(tx, book);
      if (
        epochs &&
        batch.records.some(({ epoch }) => epoch <= epochs.closed || epoch > epochs.newest)
      )
        throw new Undo<Stored>({ state: 'stale', epochs });

      const ids = sql.join(
        batch.records.map(({ id }) => sql`${id}`),
        sql`, `,
      );
      const held = new Map(
        (
          await tx.all<{ id: string; version: number; size: number }>(
            sql`SELECT record_id AS id, version, LENGTH(body) AS size FROM ${records} WHERE book_id = ${book} AND record_id IN (${ids})`,
          )
        ).map((row) => [row.id, row]),
      );
      const wrong = batch.records.filter(
        ({ id, version }) => version !== (held.get(id)?.version ?? 0) + 1,
      );
      if (wrong.length > 0) {
        const wanted = sql.join(
          wrong.map(({ id }) => sql`${id}`),
          sql`, `,
        );
        const standing = await tx.all<SealedRecord>(
          sql`SELECT record_id AS id, version, epoch, body FROM ${records} WHERE book_id = ${book} AND record_id IN (${wanted}) ORDER BY record_id`,
        );
        const missing = wrong.filter(({ id }) => !held.has(id)).map(({ id }) => id);
        throw new Undo<Stored>({ state: 'conflict', standing, missing });
      }

      const total = { records: raised.records, bytes: raised.bytes };
      for (const { id, body } of batch.records) {
        const before = held.get(id);
        if (!before) total.records += 1;
        total.bytes += body.length - (before?.size ?? 0);
      }
      // A book that is full can still be made smaller.
      if (
        (total.records > limits.records && total.records > raised.records) ||
        (total.bytes > limits.bytes && total.bytes > raised.bytes)
      )
        throw new Undo<Stored>({ state: 'full' });

      for (const some of chunks(batch.records)) {
        const rows = some.map(
          ({ id, version, epoch, body }) =>
            sql`(${book}, ${id}, ${version}, ${epoch}, ${raised.seq}, ${Buffer.from(body)})`,
        );
        await tx.run(
          sql`INSERT INTO ${records} (book_id, record_id, version, epoch, seq, body) VALUES ${sql.join(rows, sql`, `)}
              ON CONFLICT (book_id, record_id) DO UPDATE SET version = excluded.version, epoch = excluded.epoch, seq = excluded.seq, body = excluded.body`,
        );
      }
      await tx.run(
        sql`UPDATE ${books} SET records = ${total.records}, bytes = ${total.bytes} WHERE id = ${book}`,
      );
      await tx.run(
        sql`DELETE FROM ${batches} WHERE book_id = ${book} AND stored_at < ${now - REMEMBERED_MS}`,
      );
      await tx.run(
        sql`INSERT INTO ${batches} (book_id, batch_id, seq, stored_at) VALUES (${book}, ${batch.id}, ${raised.seq}, ${now})`,
      );
      return { state: 'stored', seq: raised.seq, mark: await markOf(batch.id, now) };
    }),
  );
}

function* chunks(all: readonly SealedRecord[]): Generator<SealedRecord[]> {
  let some: SealedRecord[] = [];
  let bytes = 0;
  for (const record of all) {
    if (
      some.length === CHUNK.records ||
      (some.length > 0 && bytes + record.body.length > CHUNK.bytes)
    ) {
      yield some;
      some = [];
      bytes = 0;
    }
    some.push(record);
    bytes += record.body.length;
  }
  if (some.length > 0) yield some;
}

/**
 * What is newer than `after`, in order, a page at a time and never part of a batch. `undefined` if the book is not this person's. With `seen`, it also says
 * whether that is known here.
 */
export async function recordsAfter(
  database: RecordsDatabase,
  person: string,
  book: string,
  after: number,
  seen?: Seen,
): Promise<Page | undefined> {
  const { books, records } = database.tables;
  return database.snapshot(async (tx) => {
    const now = await first<{ seq: number; count: number }>(
      tx,
      sql`SELECT seq, records AS count FROM ${books} WHERE id = ${book} AND ${mine(tx, person, sql`${book}`)}`,
    );
    if (!now) return undefined;
    const sizes = await tx.all<{ seq: number; size: number }>(
      sql`SELECT seq, LENGTH(body) AS size FROM ${records} WHERE book_id = ${book} AND seq > ${after} ORDER BY seq LIMIT ${PAGE.records}`,
    );
    const next = endOfPage(sizes) ?? now.seq;
    const found = await tx.all<SealedRecord>(
      sql`SELECT record_id AS id, version, epoch, body FROM ${records} WHERE book_id = ${book} AND seq > ${after} AND seq <= ${next} ORDER BY seq, record_id`,
    );
    return {
      records: found,
      next,
      more: next < now.seq,
      ...now,
      mark: (await markAt(tx, book, now.seq)) ?? null,
      ...(seen ? { seen: await recognise(tx, book, now.seq, seen) } : {}),
    };
  });
}

/** The batch with which a page has enough, or `undefined` if all there is fits. The page is read by the number of its last batch, so it never holds part of one. */
function endOfPage(sizes: readonly { seq: number; size: number }[]): number | undefined {
  let bytes = 0;
  for (const [i, { seq, size }] of sizes.entries()) {
    bytes += size;
    if (i + 1 === PAGE.records || bytes >= PAGE.bytes) return seq;
  }
  return undefined;
}
