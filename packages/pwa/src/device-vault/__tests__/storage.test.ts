import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DeviceVaultError } from '../errors';
import { databaseName, indexedDbStorage, memoryStorage, type VaultStorage } from '../storage';
import { deviceVault } from '../vault';
import { PASSPHRASE, fakePage } from './helpers';

const databases = async () => (await indexedDB.databases()).map((one) => one.name);

let counter = 0;
const appId = () => `app-${++counter}`;

describe.each([
  ['memory', () => memoryStorage()],
  ['IndexedDB', () => indexedDbStorage(appId())],
] as Array<[string, () => VaultStorage]>)('a vault’s storage in %s', (_name, make) => {
  const record = (id: string) => ({ id, iv: 'iv', ct: `ct-${id}`, v: 1 as const });

  it('holds a meta, and writing it again replaces it', async () => {
    const storage = make();
    expect(await storage.readMeta()).toBeUndefined();
    const meta = { version: 1 } as never;
    await storage.writeMeta(meta);
    expect(await storage.readMeta()).toEqual(meta);
    await storage.writeMeta({ version: 1, createdAt: 2 } as never);
    expect(await storage.readMeta()).toEqual({ version: 1, createdAt: 2 });
  });

  it('holds records by id: written, read, listed, replaced and deleted', async () => {
    const storage = make();
    expect(await storage.readRecord('a')).toBeUndefined();
    await storage.writeRecord(record('a'));
    await storage.writeRecord(record('b'));
    expect(await storage.readRecord('a')).toEqual(record('a'));
    expect((await storage.readAllRecords()).map((one) => one.id).sort()).toEqual(['a', 'b']);
    await storage.writeRecord({ ...record('a'), ct: 'new' });
    expect((await storage.readRecord('a'))?.ct).toBe('new');
    await storage.deleteRecord('a');
    expect(await storage.readRecord('a')).toBeUndefined();
    await storage.deleteRecord('never-there');
  });

  it('forgets everything on destroy, and can be used again after', async () => {
    const storage = make();
    await storage.writeMeta({ version: 1 } as never);
    await storage.writeRecord(record('a'));
    await storage.destroy();
    expect(await storage.readMeta()).toBeUndefined();
    expect(await storage.readAllRecords()).toEqual([]);
    await storage.writeRecord(record('c'));
    expect((await storage.readAllRecords()).map((one) => one.id)).toEqual(['c']);
  });
});

describe('a vault in IndexedDB', () => {
  const open = (id: string) => {
    const page = fakePage();
    return deviceVault({
      appId: id,
      appName: 'Notes',
      environment: page.environment,
      now: page.now,
    });
  };

  it('is in a database named for the app, and is still there for a page that comes back', async () => {
    const id = appId();
    const first = open(id);
    await first.create({ passphrase: PASSPHRASE });
    await first.put('note', { text: 'kept' });
    expect(await databases()).toContain(databaseName(id));

    const again = open(id);
    expect(await again.exists()).toBe(true);
    expect(again.isUnlocked()).toBe(false);
    await again.unlockWithPassphrase(PASSPHRASE);
    expect(await again.get('note')).toEqual({ text: 'kept' });
  });

  it('keeps each app’s vault apart', async () => {
    const one = open(appId());
    const two = open(appId());
    await one.create({ passphrase: PASSPHRASE });
    expect(await two.exists()).toBe(false);
  });

  it('keeps no key name or value in what the browser stores', async () => {
    const id = appId();
    const vault = open(id);
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('note:private-title', 'the plain words');
    const storage = indexedDbStorage(id);
    const stored = JSON.stringify([await storage.readMeta(), await storage.readAllRecords()]);
    expect(stored).not.toContain('note:private-title');
    expect(stored).not.toContain('the plain words');
  });

  it('deletes the database on destroy', async () => {
    const id = appId();
    const vault = open(id);
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('k', 'v');
    await vault.destroy();
    expect(await databases()).not.toContain(databaseName(id));
    expect(await vault.exists()).toBe(false);
  });

  it('says a page with no IndexedDB at all, a server render for one, is unsupported, not a ReferenceError', async () => {
    const original = globalThis.indexedDB;
    Reflect.deleteProperty(globalThis, 'indexedDB');
    try {
      const storage = indexedDbStorage(appId());
      await expect(storage.readMeta()).rejects.toMatchObject({ code: 'unsupported' });
      await expect(storage.destroy()).rejects.toMatchObject({ code: 'unsupported' });
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', { value: original, configurable: true });
    }
  });

  it('says a vault that cannot be opened is unsupported, not a crash', async () => {
    const original = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', {
      value: {
        open: () => {
          const request: { onerror?: () => void; error: Error } = { error: new Error('no') };
          queueMicrotask(() => request.onerror?.());
          return request;
        },
      },
      configurable: true,
    });
    try {
      await expect(indexedDbStorage(appId()).readMeta()).rejects.toMatchObject({
        code: 'unsupported',
      });
      await expect(indexedDbStorage(appId()).readMeta()).rejects.toBeInstanceOf(DeviceVaultError);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', { value: original, configurable: true });
    }
  });
});
