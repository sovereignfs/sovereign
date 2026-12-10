/**
 * Where a vault's bytes rest. A small interface, so the cryptography is tested with no browser and an app's own tests can keep a
 * vault in memory. Only ciphertext and the meta (which holds no secret) ever pass through it.
 */
import { DeviceVaultError } from './errors.js';
import type { EncryptedRecord, VaultMeta } from './types.js';

export interface VaultStorage {
  readMeta(): Promise<VaultMeta | undefined>;
  /** One write: the whole meta replaces the old one or nothing does. */
  writeMeta(meta: VaultMeta): Promise<void>;
  readRecord(id: string): Promise<EncryptedRecord | undefined>;
  writeRecord(record: EncryptedRecord): Promise<void>;
  deleteRecord(id: string): Promise<void>;
  readAllRecords(): Promise<EncryptedRecord[]>;
  /** Deletes everything the vault kept: its meta and every record. */
  destroy(): Promise<void>;
}

/** A vault's storage in memory: for tests, and for a page that is to keep nothing. */
export function memoryStorage(): VaultStorage {
  let meta: VaultMeta | undefined;
  const records = new Map<string, EncryptedRecord>();
  return {
    readMeta: () => Promise.resolve(meta === undefined ? undefined : structuredClone(meta)),
    writeMeta: (next) => {
      meta = structuredClone(next);
      return Promise.resolve();
    },
    readRecord: (id) => {
      const found = records.get(id);
      return Promise.resolve(found === undefined ? undefined : { ...found });
    },
    writeRecord: (record) => {
      records.set(record.id, { ...record });
      return Promise.resolve();
    },
    deleteRecord: (id) => {
      records.delete(id);
      return Promise.resolve();
    },
    readAllRecords: () => Promise.resolve([...records.values()].map((record) => ({ ...record }))),
    destroy: () => {
      meta = undefined;
      records.clear();
      return Promise.resolve();
    },
  };
}

const META_STORE = 'meta';
const DATA_STORE = 'data';
const META_KEY = 'meta';

/** The name of an app's database. */
export const databaseName = (appId: string) => `sovereign-device-vault:${appId}`;

/**
 * IndexedDB, in the database `sovereign-device-vault:<appId>`: a `meta` store with the one record, and a `data` store of records by
 * id. A request settles when its transaction has committed, not when the request succeeded: a page that navigates away right after a
 * write would otherwise leave before it was kept.
 */
export function indexedDbStorage(appId: string): VaultStorage {
  const name = databaseName(appId);
  let opening: Promise<IDBDatabase> | undefined;
  const database = () =>
    // A page that is rendered on a server, or a browser with no IndexedDB, has none: said as `unsupported`, not as a ReferenceError.
    typeof indexedDB === 'undefined'
      ? Promise.reject(new DeviceVaultError('unsupported'))
      : (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(name, 1);
          request.onupgradeneeded = () => {
            request.result.createObjectStore(META_STORE);
            request.result.createObjectStore(DATA_STORE, { keyPath: 'id' });
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () =>
            reject(
              new DeviceVaultError('unsupported', 'This browser can’t keep a vault here.', {
                cause: request.error,
              }),
            );
        }));
  const run = async <T>(
    store: typeof META_STORE | typeof DATA_STORE,
    mode: IDBTransactionMode,
    act: (store: IDBObjectStore) => IDBRequest<T>,
  ) => {
    const db = await database();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const request = act(transaction.objectStore(store));
      const refused = () =>
        reject(request.error ?? transaction.error ?? new Error('IndexedDB refused.'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = refused;
      transaction.onabort = refused;
    });
  };
  return {
    readMeta: async () =>
      (await run<VaultMeta | undefined>(META_STORE, 'readonly', (s) => s.get(META_KEY))) ??
      undefined,
    writeMeta: async (meta) => {
      await run(META_STORE, 'readwrite', (s) => s.put(meta, META_KEY));
    },
    readRecord: async (id) =>
      (await run<EncryptedRecord | undefined>(DATA_STORE, 'readonly', (s) => s.get(id))) ??
      undefined,
    writeRecord: async (record) => {
      await run(DATA_STORE, 'readwrite', (s) => s.put(record));
    },
    deleteRecord: async (id) => {
      await run(DATA_STORE, 'readwrite', (s) => s.delete(id));
    },
    readAllRecords: () => run<EncryptedRecord[]>(DATA_STORE, 'readonly', (s) => s.getAll()),
    destroy: async () => {
      if (typeof indexedDB === 'undefined') throw new DeviceVaultError('unsupported');
      // Closed first: a deletion waits for every connection, and this page's own would hold it up.
      if (opening) (await opening.catch(() => undefined))?.close();
      opening = undefined;
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error ?? new Error('IndexedDB refused.'));
      });
    },
  };
}
