import type { Database, Executor } from '@sovereignfs/database';
import { type SQL, sql } from 'drizzle-orm';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generatePushKeys } from '../keys.js';
import { enqueuePush, runPushOutbox } from '../outbox.js';
import { sealWith } from '../seal.js';
import {
  type PushDatabase,
  removePushAccount,
  sqlPushStore,
  takeBackPushes,
} from '../sql-store.js';
import { pushStoreConformance, sampleSubscription } from '../testing/index.js';

/** The store in SQL on a real database: the cases every store passes, and what only this one promises. */

// `Database.run` takes `?` on every database, which is what this writes.
const written = new SQLiteSyncDialect();
export function pushDatabase(database: Database): PushDatabase {
  const on = (
    executor: Executor,
    transaction: <T>(work: (tx: PushDatabase) => Promise<T>) => Promise<T>,
  ): PushDatabase => {
    const run = (query: SQL) => {
      const { sql: text, params } = written.sqlToQuery(query);
      return executor.run(text, params);
    };
    const here: PushDatabase = {
      dialect: database.family,
      tables: { devices: sql`push_devices`, outbox: sql`push_outbox` },
      all: async <T>(query: SQL) => (await run(query)).rows as T[],
      run: async (query) => void (await run(query)),
      transaction,
    };
    return here;
  };
  const within = (tx: Executor): PushDatabase => {
    const here: PushDatabase = on(tx, (work) => work(here));
    return here;
  };
  return on(database, (work) => database.transaction((tx) => work(within(tx))));
}

const NOW = 1_800_000_000_000;
const one = sampleSubscription(1);
const item = (id: string, account = 'sama', tag = 'new') => ({
  id,
  account,
  endpoint: one.endpoint,
  message: { title: 'Lists', tag },
  dueAt: NOW,
  expiresAt: NOW + 60_000,
});

export function sqlPushStoreSuite(
  open: () => Promise<{ database: Database; close: () => Promise<void> }>,
): void {
  let database: Database;
  let db: PushDatabase;
  let close: () => Promise<void>;
  const over = new Set<string>();

  const storeOf = (session: string | undefined = 'a-session', secret = 'a secret', on = db) =>
    sqlPushStore({
      database: async () => on,
      seal: sealWith(secret),
      whichLast: async (sessions) => new Set(sessions.filter((id) => !over.has(id))),
      session,
    });
  const empty = async () => {
    over.clear();
    await database.run('DELETE FROM push_outbox');
    await database.run('DELETE FROM push_devices');
    return storeOf();
  };
  const waiting = async () =>
    (await database.run('SELECT id FROM push_outbox ORDER BY id')).rows.map((row) => row.id);

  beforeAll(async () => {
    ({ database, close } = await open());
    db = pushDatabase(database);
    await database.run(
      'CREATE TABLE push_devices (endpoint text PRIMARY KEY, account text NOT NULL, session text NOT NULL, keys text NOT NULL, saved_at bigint NOT NULL)',
    );
    await database.run(
      'CREATE TABLE push_outbox (id text PRIMARY KEY, account text NOT NULL, endpoint text NOT NULL, tag text NOT NULL, message text NOT NULL, attempts bigint NOT NULL, due_at bigint NOT NULL, claimed_until bigint NOT NULL, expires_at bigint NOT NULL)',
    );
  });
  afterAll(() => close());

  describe('passes the conformance suite', () => {
    for (const { name, run } of pushStoreConformance(empty)) it(name, run);
  });

  describe('a device', () => {
    it('is told nothing once its session is over, not even what was waiting', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      await store.enqueue([item('p1')]);
      over.add('a-session');
      expect(await store.claim(NOW, 1000, 10)).toEqual([]);
      over.clear();
      expect(await store.devices('sama')).toEqual([]);
      expect(await waiting()).toEqual([]);
    });

    it('goes on being told when it says so again in a new session', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      await storeOf('another').saveDevice('sama', one, NOW + 1);
      over.add('a-session');
      expect(await store.devices('sama')).toEqual([one]);
    });

    it('stays when it is turned on again just as its old session is found to be over', async () => {
      await (await empty()).saveDevice('sama', one, NOW);
      const slow = sqlPushStore({
        database: async () => db,
        seal: sealWith('a secret'),
        whichLast: async () => {
          await storeOf('another').saveDevice('sama', one, NOW + 1);
          return new Set();
        },
      });
      expect(await slow.devices('sama')).toEqual([]);
      expect(await storeOf('another').devices('sama')).toEqual([one]);
    });

    it('is saved for a session and never without one', async () => {
      await empty();
      const store = sqlPushStore({
        database: async () => db,
        seal: sealWith('a secret'),
        whichLast: async (sessions) => new Set(sessions),
      });
      await expect(store.saveDevice('sama', one, NOW)).rejects.toThrow(/session/);
    });

    it('has its keys sealed, for its account and nobody else', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      const rows = JSON.stringify((await database.run('SELECT * FROM push_devices')).rows);
      expect(rows).toContain(one.endpoint);
      expect(rows).not.toContain(one.auth);
      expect(rows).not.toContain(one.p256dh);
      await database.run("UPDATE push_devices SET account = 'amara'");
      expect(await store.devices('amara')).toEqual([]);
    });

    it('is forgotten when the secret of the app has changed', async () => {
      await (await empty()).saveDevice('sama', one, NOW);
      expect(await storeOf('a-session', 'another secret').devices('sama')).toEqual([]);
    });
  });

  describe('a waiting push', () => {
    it('whose device went, or became another account’s, is removed and reaches nobody', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      await store.enqueue([item('p1')]);
      // As when it was queued while the device changed hands: the rows are there, and saving did not see them.
      await database.run('DELETE FROM push_devices');
      await storeOf().saveDevice('amara', one, NOW);
      await database.run('DELETE FROM push_outbox');
      await store.enqueue([item('p2', 'amara')]);
      await database.run(
        "INSERT INTO push_outbox SELECT 'p1', 'sama', endpoint, tag, message, attempts, due_at, claimed_until, expires_at FROM push_outbox",
      );
      await database.run(
        "INSERT INTO push_outbox SELECT 'p3', account, 'https://fcm.googleapis.com/fcm/send/gone', tag, message, attempts, due_at, claimed_until, expires_at FROM push_outbox WHERE id = 'p2'",
      );
      expect((await store.claim(NOW, 1000, 10)).map((row) => row.id)).toEqual(['p2']);
      expect(await waiting()).toEqual(['p2']);
    });

    it('is taken back by its tag, and only one that no device was told of', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      await store.enqueue([item('p1'), item('p2', 'sama', 'ask')]);
      expect(await takeBackPushes(db, 'amara', 'new')).toBe(false);
      expect(await takeBackPushes(db, 'sama', 'new')).toBe(true);
      expect(await waiting()).toEqual(['p2']);
      await store.claim(NOW, 1000, 10);
      expect(await takeBackPushes(db, 'sama', 'ask')).toBe(false);
    });

    it('is never sent when the change that raised it is rolled back', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      await expect(
        db.transaction(async (tx) => {
          const within = storeOf('a-session', 'a secret', tx);
          const message = { title: 'Hi' };
          expect(await enqueuePush(within, { account: 'sama', message, now: NOW })).toBe(1);
          throw new Error('the change failed');
        }),
      ).rejects.toThrow('the change failed');
      const settings = { ...generatePushKeys(), subject: 'https://app.example.com' };
      const fetch = () => Promise.reject(new Error('nothing is to be sent'));
      expect(await runPushOutbox({ store, settings, now: NOW, fetch })).toEqual({
        sent: 0,
        retry: 0,
        dropped: 0,
        forgotten: 0,
      });
    });

    it('goes with its account, in the transaction that deletes it', async () => {
      const store = await empty();
      await store.saveDevice('sama', one, NOW);
      await store.enqueue([item('p1')]);
      await expect(
        db.transaction(async (tx) => {
          await removePushAccount(tx, 'sama');
          throw new Error('not deleted after all');
        }),
      ).rejects.toThrow('not deleted');
      expect(await waiting()).toEqual(['p1']);
      await db.transaction((tx) => removePushAccount(tx, 'sama'));
      expect([await waiting(), await store.devices('sama')]).toEqual([[], []]);
    });
  });
}
