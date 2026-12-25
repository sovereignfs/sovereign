import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client/node';
import { type SQL, sql } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import { drizzle } from 'drizzle-orm/libsql/node';
import type { RecordsDatabase } from './server/store.js';

/** A server's database for a test: a SQLite file that is thrown away. The apps run the same statements on their own databases, PostgreSQL among them. */
export async function testDatabase({
  onePerPerson,
  epochs = false,
}: {
  onePerPerson: boolean;
  epochs?: boolean;
}) {
  const folder = mkdtempSync(join(tmpdir(), 'records-test-'));
  const client = createClient({ url: `file:${join(folder, 'test.db')}`, timeout: 5000 });
  for (const statement of [
    'CREATE TABLE books (id TEXT PRIMARY KEY, seq INTEGER NOT NULL, records INTEGER NOT NULL, bytes INTEGER NOT NULL)',
    `CREATE TABLE members (book_id TEXT NOT NULL, person_id TEXT NOT NULL ${onePerPerson ? 'UNIQUE' : ''}, keyring TEXT NOT NULL, PRIMARY KEY (book_id, person_id))`,
    'CREATE TABLE records (book_id TEXT NOT NULL, record_id TEXT NOT NULL, version INTEGER NOT NULL, epoch INTEGER NOT NULL, seq INTEGER NOT NULL, body BLOB NOT NULL, PRIMARY KEY (book_id, record_id))',
    'CREATE TABLE batches (book_id TEXT NOT NULL, batch_id TEXT NOT NULL, seq INTEGER NOT NULL, stored_at INTEGER NOT NULL, PRIMARY KEY (book_id, batch_id))',
    ...(epochs
      ? [
          'CREATE TABLE epochs (book_id TEXT PRIMARY KEY, newest INTEGER NOT NULL, closed INTEGER NOT NULL)',
        ]
      : []),
  ])
    await client.execute(statement);

  const tables = {
    books: sql`books`,
    members: sql`members`,
    records: sql`records`,
    batches: sql`batches`,
    ...(epochs ? { epochs: sql`epochs` } : {}),
  };
  /** libSQL waits for a lock on the one thread there is, so what is not in a transaction waits for its turn here. */
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const turn = last.then(work, work);
    last = turn.catch(() => undefined);
    return turn;
  };
  const on = (
    db: Pick<LibSQLDatabase, 'all' | 'run'>,
    turn: <T>(work: () => Promise<T>) => Promise<T>,
  ): RecordsDatabase => ({
    tables,
    all: <T>(query: SQL) =>
      turn(async () => {
        const rows = (await db.all(query)) as Record<string, unknown>[];
        for (const row of rows)
          for (const [name, value] of Object.entries(row))
            if (value instanceof ArrayBuffer) row[name] = new Uint8Array(value);
        return rows as T[];
      }),
    run: (query) => turn(async () => void (await db.run(query))),
    transaction,
    snapshot: transaction,
  });
  const db = drizzle(client);
  function transaction<T>(work: (tx: RecordsDatabase) => Promise<T>): Promise<T> {
    return inTurn(() => db.transaction((tx) => work(on(tx, (each) => each()))));
  }
  return {
    database: on(db, inTurn),
    close: () => {
      client.close();
      rmSync(folder, { recursive: true });
    },
  };
}
