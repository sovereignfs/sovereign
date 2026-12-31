import { type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import type { PushMessage } from './message.js';
import type { Seal } from './seal.js';
import { MAX_DEVICES, type ClaimedPush, type PushStore } from './store.js';
import type { Subscription } from './subscription.js';

/**
 * `@sovereignfs/push/sql-store`: a {@link PushStore} for an app that has its database through Drizzle (RFC 0009 amendment 1). The only
 * entry that needs `drizzle-orm`, which the app has already.
 *
 * **A device belongs to the session that turned it on.** Once that is over, however it ended, the device is told nothing more, not even
 * what was waiting, and is forgotten the next time the store comes across it.
 */

/**
 * The app's database, as much of it as is needed here. The app opens it, makes the tables and says how a statement is run. The
 * statements are standard SQL, for SQLite and PostgreSQL alike.
 */
export interface PushDatabase {
  readonly dialect: 'sqlite' | 'postgres';
  readonly tables: {
    /** `endpoint` (its primary key), `account`, `session` and `keys`, all text, and the whole number `saved_at`. */
    readonly devices: SQLWrapper;
    /**
     * `id` (its primary key), `account`, `endpoint`, `tag` and `message`, all text, and the whole numbers `attempts`, `due_at`,
     * `claimed_until` and `expires_at`. No foreign key is needed.
     */
    readonly outbox: SQLWrapper;
  };
  all<T>(query: SQL): Promise<T[]>;
  run(query: SQL): Promise<void>;
  /** All of `work` or, if it throws, nothing of it. On the database of a transaction, `work` is part of that one. */
  transaction<T>(work: (tx: PushDatabase) => Promise<T>): Promise<T>;
}

export interface SqlPushStoreOptions {
  /** The app's database, or that of a transaction, to queue a push with the change that raised it. */
  readonly database: () => Promise<PushDatabase>;
  readonly seal: Seal;
  /** Of these sessions, those that are not over. The app's own: it knows where its sessions are kept. */
  readonly whichLast: (sessions: readonly string[]) => Promise<ReadonlySet<string>>;
  /** The session of whoever turns a device on. Only `saveDevice` needs one. */
  readonly session?: string | undefined;
}

interface DeviceRow {
  readonly endpoint: string;
  readonly account: string;
  readonly session: string;
  readonly keys: string;
}
interface OutboxRow {
  readonly id: string;
  readonly account: string;
  readonly endpoint: string;
  readonly message: string;
  readonly attempts: number;
  readonly dueAt: number;
  readonly expiresAt: number;
}

/** Whose device it is, so that somebody who can write in the database gets nothing by putting it on another account. */
const about = (account: string, endpoint: string) => `${account} ${endpoint}`;

export function sqlPushStore(options: SqlPushStoreOptions): PushStore {
  const { database, seal, whichLast, session } = options;

  /** Forgets a device as it was read. One that was turned on again since stays. */
  const forgetAsRead = async ({ endpoint, session: of, keys }: DeviceRow): Promise<void> =>
    (await database()).transaction(async (tx) => {
      const { devices, outbox } = tx.tables;
      await tx.run(
        sql`DELETE FROM ${devices} WHERE endpoint = ${endpoint} AND session = ${of} AND keys = ${keys}`,
      );
      await tx.run(
        sql`DELETE FROM ${outbox} WHERE endpoint = ${endpoint}
            AND NOT EXISTS (SELECT 1 FROM ${devices} WHERE endpoint = ${endpoint})`,
      );
    });

  /** Those that can still be told something. The others are forgotten. */
  async function openAll(
    rows: readonly DeviceRow[],
  ): Promise<{ account: string; subscription: Subscription }[]> {
    if (rows.length === 0) return [];
    const last = await whichLast([...new Set(rows.map((row) => row.session))]);
    const open: { account: string; subscription: Subscription }[] = [];
    for (const row of rows) {
      const { account, endpoint } = row;
      const keys = last.has(row.session)
        ? seal.open(row.keys, about(account, endpoint))
        : undefined;
      if (keys === undefined) await forgetAsRead(row);
      else {
        const { p256dh, auth } = JSON.parse(keys) as Omit<Subscription, 'endpoint'>;
        open.push({ account, subscription: { endpoint, p256dh, auth } });
      }
    }
    return open;
  }

  const remove = async (id: string): Promise<void> => {
    const db = await database();
    await db.run(sql`DELETE FROM ${db.tables.outbox} WHERE id = ${id}`);
  };

  return {
    async saveDevice(account, { endpoint, p256dh, auth }, now) {
      if (session === undefined) throw new Error('a device is saved for a session');
      const keys = seal.seal(JSON.stringify({ p256dh, auth }), about(account, endpoint));
      await (
        await database()
      ).transaction(async (tx) => {
        const { devices, outbox } = tx.tables;
        await tx.run(
          sql`DELETE FROM ${outbox} WHERE endpoint = ${endpoint} AND account <> ${account}`,
        );
        await tx.run(
          sql`INSERT INTO ${devices} (endpoint, account, session, keys, saved_at)
              VALUES (${endpoint}, ${account}, ${session}, ${keys}, ${now})
              ON CONFLICT (endpoint) DO UPDATE SET account = excluded.account, session = excluded.session,
                keys = excluded.keys, saved_at = excluded.saved_at`,
        );
        await tx.run(
          sql`DELETE FROM ${devices} WHERE account = ${account} AND endpoint NOT IN (
                SELECT endpoint FROM ${devices} WHERE account = ${account}
                ORDER BY saved_at DESC, endpoint DESC LIMIT ${MAX_DEVICES})`,
        );
        await tx.run(
          sql`DELETE FROM ${outbox} WHERE account = ${account}
              AND endpoint NOT IN (SELECT endpoint FROM ${devices} WHERE account = ${account})`,
        );
      });
    },

    async removeDevice(account, endpoint) {
      await (
        await database()
      ).transaction(async (tx) => {
        for (const table of [tx.tables.outbox, tx.tables.devices])
          await tx.run(
            sql`DELETE FROM ${table} WHERE endpoint = ${endpoint} AND account = ${account}`,
          );
      });
    },

    async devices(account) {
      const db = await database();
      const rows = await db.all<DeviceRow>(
        sql`SELECT endpoint, account, session, keys FROM ${db.tables.devices}
            WHERE account = ${account} ORDER BY saved_at, endpoint`,
      );
      return (await openAll(rows)).map(({ subscription }) => subscription);
    },

    removeAccount: async (account) => removePushAccount(await database(), account),

    async forget(endpoint) {
      await (
        await database()
      ).transaction(async (tx) => {
        for (const table of [tx.tables.outbox, tx.tables.devices])
          await tx.run(sql`DELETE FROM ${table} WHERE endpoint = ${endpoint}`);
      });
    },

    async enqueue(items) {
      await (
        await database()
      ).transaction(async (tx) => {
        const { devices, outbox } = tx.tables;
        for (const { id, account, endpoint, message, dueAt, expiresAt } of items) {
          // Only for a device that is the account's: never a push to somebody else's.
          const there = await tx.all(
            sql`SELECT 1 AS there FROM ${devices} WHERE endpoint = ${endpoint} AND account = ${account}`,
          );
          if (there.length === 0) continue;
          await tx.run(
            sql`INSERT INTO ${outbox} (id, account, endpoint, tag, message, attempts, due_at, claimed_until, expires_at)
                VALUES (${id}, ${account}, ${endpoint}, ${message.tag ?? ''}, ${JSON.stringify(message)}, 0, ${dueAt}, 0, ${expiresAt})`,
          );
        }
      });
    },

    async claim(now, leaseMs, batch) {
      const db = await database();
      const { devices, outbox } = db.tables;
      // SQLite has one writer at a time and needs no word for it.
      const lock = db.dialect === 'postgres' ? sql`FOR UPDATE SKIP LOCKED` : sql``;
      const rows = await db.all<OutboxRow>(
        sql`UPDATE ${outbox} SET attempts = attempts + 1, claimed_until = ${now + leaseMs}
            WHERE id IN (SELECT id FROM ${outbox} WHERE due_at <= ${now} AND claimed_until <= ${now}
              ORDER BY due_at, id LIMIT ${batch} ${lock})
              AND due_at <= ${now} AND claimed_until <= ${now}
            RETURNING id, account, endpoint, message, attempts, due_at AS "dueAt", expires_at AS "expiresAt"`,
      );
      if (rows.length === 0) return [];
      const endpoints = [...new Set(rows.map((row) => row.endpoint))].map((one) => sql`${one}`);
      const open = await openAll(
        await db.all<DeviceRow>(
          sql`SELECT endpoint, account, session, keys FROM ${devices} WHERE endpoint IN (${sql.join(endpoints, sql`, `)})`,
        ),
      );
      const claimed: ClaimedPush[] = [];
      for (const row of rows) {
        const device = open.find(
          ({ account, subscription }) =>
            account === row.account && subscription.endpoint === row.endpoint,
        );
        // Its device went, or became somebody else's, while it was queued: nobody is left whom it is for.
        if (!device) await remove(row.id);
        else
          claimed.push({
            ...row,
            message: JSON.parse(row.message) as PushMessage,
            attempts: Number(row.attempts),
            dueAt: Number(row.dueAt),
            expiresAt: Number(row.expiresAt),
            subscription: device.subscription,
          });
      }
      return claimed.sort((a, b) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : 1));
    },

    done: remove,
    drop: remove,
    async later(id, at) {
      const db = await database();
      await db.run(
        sql`UPDATE ${db.tables.outbox} SET due_at = ${at}, claimed_until = 0 WHERE id = ${id}`,
      );
    },
  };
}

/** Every device of an account and what waits for it, in the transaction that deletes the account. It needs no seal and no session. */
export const removePushAccount = (database: PushDatabase, account: string): Promise<void> =>
  database.transaction(async (tx) => {
    for (const table of [tx.tables.outbox, tx.tables.devices])
      await tx.run(sql`DELETE FROM ${table} WHERE account = ${account}`);
  });

/**
 * Takes back what an account was to be told with this `tag` and no device was yet, for a push that is queued for later and that somebody
 * who has looked at the app needs no more. Whether there was any. One that is being sent, or was tried, stays.
 */
export async function takeBackPushes(
  database: PushDatabase,
  account: string,
  tag: string,
): Promise<boolean> {
  const rows = await database.all(
    sql`DELETE FROM ${database.tables.outbox}
        WHERE account = ${account} AND tag = ${tag} AND attempts = 0 RETURNING id`,
  );
  return rows.length > 0;
}
