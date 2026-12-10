import { describe, expect, it, vi } from 'vitest';
import { DeviceVaultError } from '../errors';
import { memoryStorage } from '../storage';
import { deviceVault } from '../vault';
import { PASSPHRASE, fakePage } from './helpers';

const make = (storage = memoryStorage()) => {
  const page = fakePage();
  const vault = deviceVault({
    appId: 'notes',
    appName: 'Notes',
    storage,
    environment: page.environment,
    now: page.now,
    rpId: 'notes.example.test',
  });
  return { vault, storage, page };
};

const code = async (run: () => Promise<unknown> | unknown) => {
  try {
    await run();
  } catch (error) {
    return error instanceof DeviceVaultError ? error.code : error;
  }
  return 'did not throw';
};

describe('making a vault with a passphrase', () => {
  it('leaves it open, and open again after a lock with the same passphrase', async () => {
    const { vault } = make();
    expect(await vault.exists()).toBe(false);
    expect(await vault.create({ passphrase: PASSPHRASE })).toEqual({});
    expect(await vault.exists()).toBe(true);
    expect(vault.isUnlocked()).toBe(true);
    await vault.put('a', { n: 1 });
    vault.lock();
    expect(vault.isUnlocked()).toBe(false);
    await vault.unlockWithPassphrase(PASSPHRASE);
    expect(await vault.get('a')).toEqual({ n: 1 });
  });

  it('refuses a short passphrase, and a second vault on the same device', async () => {
    const { vault } = make();
    expect(await code(() => vault.create({ passphrase: 'too short' }))).toBe('weak-passphrase');
    expect(await vault.exists()).toBe(false);
    await vault.create({ passphrase: PASSPHRASE });
    expect(await code(() => vault.create({ passphrase: PASSPHRASE }))).toBe('exists');
  });

  it('says a wrong passphrase is wrong and stays locked', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    vault.lock();
    expect(await code(() => vault.unlockWithPassphrase('another long passphrase'))).toBe(
      'wrong-passphrase',
    );
    expect(vault.isUnlocked()).toBe(false);
  });

  it('says there is no vault to open, when there is none', async () => {
    const { vault } = make();
    expect(await code(() => vault.unlockWithPassphrase(PASSPHRASE))).toBe('missing');
  });

  it('keeps nothing readable: no key name, no value, no secret in what is stored', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('note:private-title', { text: 'the plain words' });
    const stored = JSON.stringify([await storage.readMeta(), await storage.readAllRecords()]);
    for (const secret of ['note:private-title', 'the plain words', PASSPHRASE]) {
      expect(stored).not.toContain(secret);
    }
  });

  it('keeps no secret in the meta that opens a record without the passphrase', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('k', 'v');
    const meta = await storage.readMeta();
    expect(Object.keys(meta ?? {}).sort()).toEqual(
      ['createdAt', 'passkeys', 'passphrase', 'rpId', 'settings', 'vaultId', 'version'].sort(),
    );
  });
});

describe('the records', () => {
  it('puts, gets, lists, overwrites and deletes', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('b', 2);
    await vault.put('a', 'one');
    expect(await vault.keys()).toEqual(['a', 'b']);
    await vault.put('a', 'uno');
    expect(await vault.get('a')).toBe('uno');
    expect(await vault.keys()).toEqual(['a', 'b']);
    await vault.delete('a');
    expect(await vault.get('a')).toBeUndefined();
    expect(await vault.keys()).toEqual(['b']);
  });

  it('answers nothing for a key it was never given', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    expect(await vault.get('nothing')).toBeUndefined();
  });

  it('refuses a value JSON would drop', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await expect(vault.put('k', undefined)).rejects.toThrow(TypeError);
  });

  it('does not open a record moved to another key’s place', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('a', 'alpha');
    await vault.put('b', 'beta');
    const [one, two] = await storage.readAllRecords();
    await storage.writeRecord({
      ...(one as NonNullable<typeof one>),
      id: (two as NonNullable<typeof two>).id,
    });
    expect(await code(() => vault.get('b'))).toBe('corrupt');
  });

  it('does not open another vault’s records', async () => {
    const first = make();
    const second = make();
    await first.vault.create({ passphrase: PASSPHRASE });
    await second.vault.create({ passphrase: PASSPHRASE });
    await first.vault.put('k', 'first');
    await second.vault.put('k', 'second');
    const [theirs] = await first.storage.readAllRecords();
    const [mine] = await second.storage.readAllRecords();
    // First's ciphertext, put where second keeps 'k': it is under another vault's keys.
    await second.storage.writeRecord({
      ...(theirs as NonNullable<typeof theirs>),
      id: (mine as NonNullable<typeof mine>).id,
    });
    expect(await code(() => second.vault.get('k'))).toBe('corrupt');
  });
});

describe('a locked vault', () => {
  it('throws locked from every data call and every change', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    vault.lock();
    for (const call of [
      () => vault.put('k', 1),
      () => vault.get('k'),
      () => vault.delete('k'),
      () => vault.keys(),
      () => vault.addPasskey('x', { passphrase: PASSPHRASE }),
      () => vault.removePasskey('x', { passphrase: PASSPHRASE }),
      () => vault.changePassphrase('another long passphrase', { passphrase: PASSPHRASE }),
      () => vault.updateSettings({ idleLockMs: 5000 }),
    ]) {
      expect(await code(call)).toBe('locked');
    }
  });

  it('tells its listeners once for each way it changes, and not for a lock of a locked vault', async () => {
    const { vault } = make();
    const events: string[] = [];
    vault.on('locked', () => events.push('locked'));
    const stop = vault.on('unlocked', () => events.push('unlocked'));
    await vault.create({ passphrase: PASSPHRASE });
    vault.lock();
    vault.lock();
    stop();
    await vault.unlockWithPassphrase(PASSPHRASE);
    expect(events).toEqual(['unlocked', 'locked']);
  });

  it('is still told of a lock when one listener throws', async () => {
    const { vault } = make();
    const heard = vi.fn();
    vault.on('locked', () => {
      throw new Error('a listener’s own fault');
    });
    vault.on('locked', heard);
    await vault.create({ passphrase: PASSPHRASE });
    vault.lock();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(vault.isUnlocked()).toBe(false);
  });

  it('throws locked for a write that was under way when the lock came', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    const pending = vault.put('k', 'v');
    vault.lock();
    expect(await code(() => pending)).toBe('locked');
    expect(await storage.readAllRecords()).toEqual([]);
  });
});

describe('the passphrase', () => {
  it('can be changed, after proving the old one, and the old one stops working', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('k', 'kept');
    expect(
      await code(() =>
        vault.changePassphrase('another long passphrase', { passphrase: 'not the passphrase' }),
      ),
    ).toBe('wrong-passphrase');
    await vault.changePassphrase('another long passphrase', { passphrase: PASSPHRASE });
    vault.lock();
    expect(await code(() => vault.unlockWithPassphrase(PASSPHRASE))).toBe('wrong-passphrase');
    await vault.unlockWithPassphrase('another long passphrase');
    expect(await vault.get('k')).toBe('kept');
  });

  it('is not changed to a short one', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    expect(await code(() => vault.changePassphrase('short', { passphrase: PASSPHRASE }))).toBe(
      'weak-passphrase',
    );
  });

  it('asks a vault with no passkey for the passphrase, not a passkey, to prove', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    expect(await code(() => vault.changePassphrase('another long passphrase'))).toBe('no-passkey');
  });
});

describe('what is stored', () => {
  it('is checked: a meta of another shape is corrupt, never guessed at', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    vault.lock();
    const meta = await storage.readMeta();
    await storage.writeMeta({ ...(meta as NonNullable<typeof meta>), version: 2 as unknown as 1 });
    expect(await code(() => vault.unlockWithPassphrase(PASSPHRASE))).toBe('corrupt');
  });

  it('is deleted, with every record, by destroy, whatever the vault’s state', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await vault.put('k', 'v');
    await vault.destroy();
    expect(vault.isUnlocked()).toBe(false);
    expect(await vault.exists()).toBe(false);
    expect(await storage.readAllRecords()).toEqual([]);
    expect(await code(() => vault.unlockWithPassphrase(PASSPHRASE))).toBe('missing');
    await vault.create({ passphrase: 'a different long passphrase' });
    expect(await vault.keys()).toEqual([]);
  });

  it('keeps one meta through two changes made at the same moment', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    await Promise.all([
      vault.updateSettings({ idleLockMs: 10_000 }),
      vault.updateSettings({ backgroundLockMs: 4_000 }),
    ]);
    expect(await vault.settings()).toEqual({ idleLockMs: 10_000, backgroundLockMs: 4_000 });
  });
});

describe('the app id', () => {
  it('is letters, digits, dots, dashes and underscores', () => {
    expect(() => deviceVault({ appId: 'a/b', appName: 'x', storage: memoryStorage() })).toThrow(
      TypeError,
    );
    expect(() => deviceVault({ appId: '', appName: 'x', storage: memoryStorage() })).toThrow(
      TypeError,
    );
  });

  it('can be used before the page exists: nothing is read from a browser global', async () => {
    const vault = deviceVault({ appId: 'notes', appName: 'Notes', storage: memoryStorage() });
    expect(vault.isUnlocked()).toBe(false);
    expect(await vault.capabilities()).toEqual({ webauthn: false, platformAuthenticator: false });
  });
});
