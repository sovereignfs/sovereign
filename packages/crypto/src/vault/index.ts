/**
 * `@sovereignfs/crypto/vault`: the vault of an app that runs with no core (sdk §9.5, RFC 0005 §4's last paragraph), on the app's own
 * database. It holds what core's vault holds (core-app §5.3), as the same records: a person's account keys, the account key wrapped
 * once for each way in, and their keys for the app. It opens none of them. The browser makes every record and unwraps every key
 * (`@sovereignfs/crypto/web`'s unlock routine); the server stores JSON and checks its shape.
 *
 * Server-only, and it imports nothing of core's: an app gives it any database with `run` and `transaction`, as
 * `@sovereignfs/database` has, and creates its tables from `vaultMigrations`.
 */
import {
  checkBase64Url32,
  checkClientId,
  checkRecord,
  checkSignature,
  checkWayIn,
  VaultError,
  type StoredWayIn,
} from './checks.js';
import { publicKeysOf, type MyKeys, type PersonKeys } from './public-keys.js';

export { publicKeysOf } from './public-keys.js';
export type { MyKeys, PersonKeys } from './public-keys.js';
export {
  checkBase64Url32,
  checkClientId,
  checkRecord,
  checkSignature,
  checkWayIn,
  VaultError,
} from './checks.js';
export type { StoredWayIn } from './checks.js';

/** A row, as a database driver returns one. */
export type VaultRow = Record<string, unknown>;

/** What the vault runs a statement on. Placeholders are `?`, as `@sovereignfs/database` takes them on every dialect. */
export interface VaultExecutor {
  run(sql: string, args?: readonly unknown[]): Promise<{ rows: VaultRow[]; rowsAffected: number }>;
}

/** The database the vault keeps its tables in. `@sovereignfs/database`'s `Database` is one. */
export interface VaultDatabase extends VaultExecutor {
  readonly family: 'sqlite' | 'postgres';
  /** Runs `fn` in a transaction: committed when it returns, rolled back when it throws. */
  transaction<T>(fn: (tx: VaultExecutor) => Promise<T>): Promise<T>;
}

/** One migration, in `@sovereignfs/database`'s shape: a name and its statements, split at `--> statement-breakpoint`. */
export interface VaultMigration {
  readonly name: string;
  readonly sql: string;
}

/** The table the vault's migrations are recorded in, apart from the app's own (`migrate(db, vaultMigrations(…), { table })`). */
export const VAULT_MIGRATIONS_TABLE = 'sv_key_migrations';

const BREAK = '\n--> statement-breakpoint\n';

function tables(timestamp: 'integer' | 'bigint'): string {
  return [
    'CREATE TABLE sv_key_settings (\n\tname text PRIMARY KEY NOT NULL,\n\tvalue text NOT NULL\n)',
    `CREATE TABLE sv_key_accounts (\n\tuser_id text PRIMARY KEY NOT NULL,\n\tsuite integer NOT NULL,\n\tunlock_salt text NOT NULL,\n\tsigning_public text NOT NULL,\n\tsigning_private text NOT NULL,\n\tkit_confirmed integer DEFAULT 0 NOT NULL,\n\tcreated_at ${timestamp} NOT NULL\n)`,
    `CREATE TABLE sv_key_wraps (\n\tuser_id text NOT NULL,\n\tway text NOT NULL,\n\twrap_id text NOT NULL,\n\trecord text NOT NULL,\n\tprf_salt text,\n\tcreated_at ${timestamp} NOT NULL,\n\tCONSTRAINT sv_key_wraps_pk PRIMARY KEY (user_id, way, wrap_id)\n)`,
    `CREATE TABLE sv_key_apps (\n\tuser_id text NOT NULL,\n\tclient_id text NOT NULL,\n\tapp_key text NOT NULL,\n\tidentity text NOT NULL,\n\tsignature text NOT NULL,\n\tcreated_at ${timestamp} NOT NULL,\n\tCONSTRAINT sv_key_apps_pk PRIMARY KEY (user_id, client_id)\n)`,
  ].join(BREAK);
}

/**
 * The vault's tables for a dialect family: `sqlite` for a SQLite file and sqld, `postgres` for PostgreSQL. The columns are core's
 * (`key_accounts`, `key_wraps`, `key_apps`), under `sv_key_` so they never meet an app's own; a timestamp is `bigint` on PostgreSQL,
 * in milliseconds. There is no table of session secrets: an app keeps its session's secret in its own session (`newSessionSecret`),
 * so it goes when the session goes.
 */
export function vaultMigrations(family: VaultDatabase['family']): VaultMigration[] {
  return [
    { name: '0000_vault', sql: tables(family === 'postgres' ? 'bigint' : 'integer') },
    // The signing key an account has for one app alone (`openApp`'s `knownAs`). Empty where an app knows the account's own.
    { name: '0001_app_signer', sql: 'ALTER TABLE sv_key_apps ADD COLUMN signer text' },
  ];
}

/**
 * The ways in an app's vault keeps: the password (or the passphrase, which is kept as one) and the kit; and passkeys, for a host that says
 * which ones an account has (`AppVaultOptions.passkeys`).
 */
export type AppVaultWay = 'password' | 'kit' | 'passkey';

export interface AppVaultOptions {
  /**
   * The credential ids of the passkeys the account has now. With it, passkeys are kept as ways in, each only while the account has it:
   * one removed by any route opens nothing afterwards. Without it a passkey's way in is refused.
   */
  readonly passkeys?: (sub: string, on: VaultExecutor) => Promise<readonly string[]>;
  readonly now?: () => number;
}

/** An account's keys, in the shape the unlock routine reads (`VaultActions.read`). */
export interface VaultAccountRow {
  readonly suite: number;
  readonly unlockSalt: string;
  readonly signingPublic: string;
  /** The wrapped private half, as JSON. */
  readonly signingPrivate: string;
  readonly kitConfirmed: boolean;
}

export interface VaultWayInRow {
  readonly way: AppVaultWay;
  readonly id: string;
  /** The record, as JSON. */
  readonly record: string;
  /** A passkey's salt. */
  readonly prfSalt?: string | undefined;
}

export interface VaultAppRow {
  readonly clientId: string;
  readonly appKey: string;
  readonly identity: string;
  readonly signature: string;
  /** The signing key the account has for this app alone, as JSON, where each app is given its own. */
  readonly signer?: string | undefined;
}

/** The vault id was made once and is gone, while accounts that were made with it are still there. */
export class VaultIdLost extends Error {
  override name = 'VaultIdLost';
  constructor() {
    super(
      'This vault has accounts and no vault id. Every key was made with the id, so a new one would lock everyone out: restore the ' +
        'sv_key_settings table from a backup.',
    );
  }
}

const VAULT_ID = 'vault_id';
const randomBase64Url = (bytes: number): string => {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = '';
  for (const byte of raw) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

/**
 * A session's secret (RFC 0005 §5): 32 random bytes, base64url. The app keeps it with its own session, gives it only to that
 * session's pages, and so loses it when the session ends however it ends. With it gone, what a browser kept opens nothing.
 */
export const newSessionSecret = (): string => randomBase64Url(32);

/**
 * An app's vault. Every method is for one person, the one the caller names, which the app's server takes from its own session and
 * never from a request. `sub` is the app's own stable id for the person: the records are bound to it.
 */
export class AppVault {
  readonly #database: VaultDatabase;
  readonly #now: () => number;
  readonly #passkeys: AppVaultOptions['passkeys'];
  readonly #ways: ReadonlySet<AppVaultWay>;

  /** `options` may be the clock alone. */
  constructor(database: VaultDatabase, options: AppVaultOptions | (() => number) = {}) {
    const { passkeys, now = Date.now } = typeof options === 'function' ? { now: options } : options;
    this.#database = database;
    this.#now = now;
    this.#passkeys = passkeys;
    this.#ways = new Set<AppVaultWay>([
      'password',
      'kit',
      ...(passkeys ? ['passkey' as const] : []),
    ]);
  }

  /**
   * The vault id (base64url, 32 bytes): where core's instance id goes in the password derivation (RFC 0005 §1.1), made the first
   * time it is asked for and never again. The sign-in page is given it. Refused with `VaultIdLost` when accounts exist and no id
   * does, since a new one would make every key unreachable.
   */
  async vaultId(): Promise<string> {
    const found = await this.#readId(this.#database);
    if (found) return found;
    return this.#database.transaction(async (tx) => {
      const again = await this.#readId(tx);
      if (again) return again;
      const accounts = await tx.run('select 1 from sv_key_accounts limit 1');
      if (accounts.rows.length > 0) throw new VaultIdLost();
      await tx.run(
        'insert into sv_key_settings (name, value) values (?, ?) on conflict (name) do nothing',
        [VAULT_ID, randomBase64Url(32)],
      );
      const made = await this.#readId(tx);
      if (!made) throw new Error('The vault id could not be stored.');
      return made;
    });
  }

  /** The person's keys and their ways in, or no account before they are set up: what `VaultActions.read` answers. */
  async read(
    sub: string,
  ): Promise<{ sub: string; account?: VaultAccountRow; waysIn: VaultWayInRow[] }> {
    const row = (
      await this.#database.run(
        'select suite, unlock_salt, signing_public, signing_private, kit_confirmed from sv_key_accounts where user_id = ?',
        [sub],
      )
    ).rows[0];
    const passkeys = new Set(await this.#passkeys?.(sub, this.#database));
    const waysIn = (
      await this.#database.run(
        'select way, wrap_id, record, prf_salt from sv_key_wraps where user_id = ? order by created_at, wrap_id',
        [sub],
      )
    ).rows
      .map((wrap) => ({
        way: String(wrap.way) as AppVaultWay,
        id: String(wrap.wrap_id),
        record: String(wrap.record),
        ...(wrap.prf_salt ? { prfSalt: String(wrap.prf_salt) } : {}),
      }))
      .filter((wayIn) => wayIn.way !== 'passkey' || passkeys.has(wayIn.id));
    if (!row) return { sub, waysIn };
    return {
      sub,
      account: {
        suite: Number(row.suite),
        unlockSalt: String(row.unlock_salt),
        signingPublic: String(row.signing_public),
        signingPrivate: String(row.signing_private),
        kitConfirmed: Number(row.kit_confirmed) === 1 || row.kit_confirmed === true,
      },
      waysIn,
    };
  }

  /** Sets a person up: their keys and their first way in, together or not at all. Refused once they are set up. */
  async setUp(
    sub: string,
    account: Omit<VaultAccountRow, 'kitConfirmed'>,
    waysIn: readonly StoredWayIn[],
  ): Promise<void> {
    if (account.suite !== 1)
      throw new VaultError('invalid', 'That suite is not one this vault keeps.');
    checkBase64Url32(account.unlockSalt, 'The unlock salt');
    checkBase64Url32(account.signingPublic, 'The signing key');
    checkRecord(account.signingPrivate, 'The signing key');
    const checked = waysIn.map((wayIn) => checkWayIn(wayIn, this.#ways));
    if (!checked.some((wayIn) => wayIn.way === 'password' || wayIn.way === 'passkey')) {
      throw new VaultError('invalid', 'An account is set up with a way in.');
    }
    const now = this.#now();
    await this.#database.transaction(async (tx) => {
      const found = await tx.run('select 1 from sv_key_accounts where user_id = ?', [sub]);
      if (found.rows.length > 0) throw new VaultError('exists', 'These keys are set up already.');
      await tx.run(
        'insert into sv_key_accounts (user_id, suite, unlock_salt, signing_public, signing_private, kit_confirmed, created_at) values (?, ?, ?, ?, ?, 0, ?)',
        [
          sub,
          account.suite,
          account.unlockSalt,
          account.signingPublic,
          account.signingPrivate,
          now,
        ],
      );
      for (const wayIn of checked) {
        await this.#requirePasskey(tx, sub, wayIn);
        await this.#insertWay(tx, sub, wayIn, now);
      }
    });
  }

  /** Adds or replaces one way in. The person must be set up. */
  async putWayIn(sub: string, wayIn: StoredWayIn): Promise<void> {
    const checked = checkWayIn(wayIn, this.#ways);
    await this.#database.transaction(async (tx) => {
      await this.#requireAccount(tx, sub);
      await this.#requirePasskey(tx, sub, checked);
      await tx.run('delete from sv_key_wraps where user_id = ? and way = ? and wrap_id = ?', [
        sub,
        checked.way,
        checked.id,
      ]);
      await this.#insertWay(tx, sub, checked, this.#now());
    });
  }

  /** Removes one way in. A password change adds the new password's way in before it removes the old. */
  async removeWayIn(sub: string, way: AppVaultWay, id: string): Promise<boolean> {
    const { rowsAffected } = await this.#database.run(
      'delete from sv_key_wraps where user_id = ? and way = ? and wrap_id = ?',
      [sub, way, id],
    );
    return rowsAffected > 0;
  }

  /** Stores the kit's way in and marks the kit kept, together. A kit kept again replaces the one before. */
  async confirmKit(sub: string, record: string): Promise<void> {
    const wayIn = checkWayIn({ way: 'kit', id: '', record }, this.#ways);
    await this.#database.transaction(async (tx) => {
      await this.#requireAccount(tx, sub);
      await tx.run("delete from sv_key_wraps where user_id = ? and way = 'kit'", [sub]);
      await this.#insertWay(tx, sub, wayIn, this.#now());
      await tx.run('update sv_key_accounts set kit_confirmed = 1 where user_id = ?', [sub]);
    });
  }

  /** The person's keys for an app, or `undefined` before they are made. */
  async app(sub: string, clientId: string): Promise<VaultAppRow | undefined> {
    const row = (
      await this.#database.run(
        'select client_id, app_key, identity, signature, signer from sv_key_apps where user_id = ? and client_id = ?',
        [sub, clientId],
      )
    ).rows[0];
    return row
      ? {
          clientId: String(row.client_id),
          appKey: String(row.app_key),
          identity: String(row.identity),
          signature: String(row.signature),
          ...(row.signer ? { signer: String(row.signer) } : {}),
        }
      : undefined;
  }

  /**
   * The person's own keys for an app, with the private halves wrapped by the app key, or `undefined` before they are made. `knownAs` is
   * their id in that app where it is another one (`openApp`). The app key itself is not among them: it is the app's page's alone.
   */
  async myKeys(sub: string, clientId: string, knownAs = sub): Promise<MyKeys | undefined> {
    const app = await this.app(sub, clientId);
    if (!app) return undefined;
    const row = (
      await this.#database.run('select signing_public from sv_key_accounts where user_id = ?', [
        sub,
      ])
    ).rows[0];
    return row ? publicKeysOf(knownAs, app, String(row.signing_public)) : undefined;
  }

  /** What another person in the app may have of them: their public keys for it, and nothing wrapped. */
  async personKeys(sub: string, clientId: string, knownAs = sub): Promise<PersonKeys | undefined> {
    const mine = await this.myKeys(sub, clientId, knownAs);
    if (!mine) return undefined;
    const { wrapped: _wrapped, ...person } = mine;
    return person;
  }

  /** Stores the person's keys for an app, the first time. Refused when they exist. */
  async putApp(sub: string, app: VaultAppRow): Promise<void> {
    checkClientId(app.clientId);
    checkRecord(app.appKey, 'The app key');
    checkRecord(app.identity, 'The app keys');
    checkSignature(app.signature);
    if (app.signer !== undefined) checkRecord(app.signer, 'The signing key');
    await this.#database.transaction(async (tx) => {
      await this.#requireAccount(tx, sub);
      const found = await tx.run('select 1 from sv_key_apps where user_id = ? and client_id = ?', [
        sub,
        app.clientId,
      ]);
      if (found.rows.length > 0)
        throw new VaultError('exists', 'The keys for this app exist already.');
      await tx.run(
        'insert into sv_key_apps (user_id, client_id, app_key, identity, signature, signer, created_at) values (?, ?, ?, ?, ?, ?, ?)',
        [
          sub,
          app.clientId,
          app.appKey,
          app.identity,
          app.signature,
          app.signer ?? null,
          this.#now(),
        ],
      );
    });
  }

  /**
   * Deletes every record of the person, on the caller's transaction when one is given: the app deletes a person's keys in the one
   * transaction that deletes the person. With them gone, what was encrypted for that person opens for no one, backups included.
   */
  async deleteAccount(sub: string, tx?: VaultExecutor): Promise<void> {
    const run = async (executor: VaultExecutor) => {
      await executor.run('delete from sv_key_apps where user_id = ?', [sub]);
      await executor.run('delete from sv_key_wraps where user_id = ?', [sub]);
      await executor.run('delete from sv_key_accounts where user_id = ?', [sub]);
    };
    if (tx) await run(tx);
    else await this.#database.transaction(run);
  }

  async #readId(executor: VaultExecutor): Promise<string | undefined> {
    const row = (await executor.run('select value from sv_key_settings where name = ?', [VAULT_ID]))
      .rows[0];
    return row ? String(row.value) : undefined;
  }

  /** A passkey's way in names one of the account's passkeys. */
  async #requirePasskey(tx: VaultExecutor, sub: string, wayIn: StoredWayIn): Promise<void> {
    if (wayIn.way !== 'passkey') return;
    if (!(await this.#passkeys?.(sub, tx))?.includes(wayIn.id))
      throw new VaultError('invalid', 'That is not one of your passkeys.');
  }

  async #requireAccount(tx: VaultExecutor, sub: string): Promise<void> {
    const found = await tx.run('select 1 from sv_key_accounts where user_id = ?', [sub]);
    if (found.rows.length === 0) throw new VaultError('not-set-up', 'These keys are not set up.');
  }

  async #insertWay(tx: VaultExecutor, sub: string, wayIn: StoredWayIn, now: number): Promise<void> {
    await tx.run(
      'insert into sv_key_wraps (user_id, way, wrap_id, record, prf_salt, created_at) values (?, ?, ?, ?, ?, ?)',
      [sub, wayIn.way, wayIn.id, wayIn.record, wayIn.prfSalt ?? null, now],
    );
  }
}
