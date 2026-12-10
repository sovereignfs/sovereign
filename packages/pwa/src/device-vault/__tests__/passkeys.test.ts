import { describe, expect, it } from 'vitest';
import { DeviceVaultError } from '../errors';
import { memoryStorage } from '../storage';
import { deviceVault } from '../vault';
import { PASSPHRASE, fakePage, fakePasskeys, type PrfMode } from './helpers';

const make = (mode: PrfMode = 'create') => {
  const page = fakePage();
  const passkeys = fakePasskeys(mode);
  const storage = memoryStorage();
  const vault = deviceVault({
    appId: 'notes',
    appName: 'Notes',
    storage,
    credentials: passkeys.credentials,
    environment: page.environment,
    now: page.now,
    rpId: 'notes.example.test',
  });
  return { vault, passkeys, storage, page };
};

const code = async (run: () => Promise<unknown> | unknown) => {
  try {
    await run();
  } catch (error) {
    return error instanceof DeviceVaultError ? error.code : error;
  }
  return 'did not throw';
};

describe('a passkey made with the vault', () => {
  it.each<PrfMode>(['create', 'get'])(
    'opens it, when the PRF output comes with the new passkey or only when it is asked again (%s)',
    async (mode) => {
      const { vault, passkeys } = make(mode);
      expect(await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } })).toEqual(
        {},
      );
      expect(passkeys.calls.create).toHaveLength(1);
      // Only a passkey that gave nothing at creation costs one more touch.
      expect(passkeys.calls.get).toHaveLength(mode === 'get' ? 1 : 0);
      await vault.put('k', 'kept');
      vault.lock();
      await vault.unlock();
      expect(await vault.get('k')).toBe('kept');
      expect((await vault.listPasskeys()).map((one) => one.label)).toEqual(['iPhone']);
    },
  );

  it('asks for a platform passkey with user verification and the PRF extension, for this app alone', async () => {
    const { vault, passkeys } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    const publicKey = passkeys.calls.create[0]?.publicKey as PublicKeyCredentialCreationOptions;
    expect(publicKey.rp).toEqual({ id: 'notes.example.test', name: 'Notes' });
    expect(publicKey.authenticatorSelection).toMatchObject({
      authenticatorAttachment: 'platform',
      userVerification: 'required',
    });
    expect(publicKey.user.name).toBe('Notes device vault');
    expect(publicKey.pubKeyCredParams.map((param) => param.alg)).toEqual([-7, -257]);
    expect(publicKey.extensions).toHaveProperty('prf.eval.first');
  });

  it('asks to unlock with every passkey it holds, each with its own PRF input, and user verification', async () => {
    const { vault, passkeys } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    await vault.addPasskey('iPad', { passphrase: PASSPHRASE });
    vault.lock();
    await vault.unlock();
    const request = passkeys.calls.get.at(-1)?.publicKey as PublicKeyCredentialRequestOptions;
    expect(request.userVerification).toBe('required');
    expect(request.rpId).toBe('notes.example.test');
    expect(request.allowCredentials).toHaveLength(2);
    const inputs = (request.extensions as unknown as { prf: { evalByCredential: object } }).prf
      .evalByCredential;
    expect(Object.keys(inputs)).toHaveLength(2);
    const salts = Object.values(inputs).map((one) =>
      Buffer.from((one as { first: Uint8Array }).first).toString('hex'),
    );
    expect(new Set(salts).size).toBe(2);
  });

  it('opens with the passkey the answer names, whichever of several it is', async () => {
    const { vault, passkeys } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    await vault.addPasskey('iPad', { passphrase: PASSPHRASE });
    const [, second] = await vault.listPasskeys();
    passkeys.state.answerWith = second?.credentialId;
    vault.lock();
    await vault.unlock();
    expect(vault.isUnlocked()).toBe(true);
    const used = (await vault.listPasskeys()).find(
      (one) => one.credentialId === second?.credentialId,
    );
    expect(used?.lastUsedAt).toBeDefined();
  });

  it('keeps the vault, with the passphrase, when the passkey gives no output, and says why', async () => {
    const { vault, passkeys } = make('none');
    const result = await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    expect(result.passkeyError?.code).toBe('no-prf');
    expect(await vault.exists()).toBe(true);
    expect(vault.isUnlocked()).toBe(true);
    expect(await vault.listPasskeys()).toEqual([]);
    expect(passkeys.calls.get).toHaveLength(1);
    vault.lock();
    expect(await code(() => vault.unlock())).toBe('no-passkey');
    await vault.unlockWithPassphrase(PASSPHRASE);
  });

  it('keeps the vault, with the passphrase, when the person closes the sheet', async () => {
    const { vault, passkeys } = make();
    passkeys.state.cancelNext = true;
    const result = await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    expect(result.passkeyError?.code).toBe('cancelled');
    expect(vault.isUnlocked()).toBe(true);
  });

  it('is the person’s to cancel at unlock too, and the vault stays locked', async () => {
    const { vault, passkeys } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    vault.lock();
    passkeys.state.cancelNext = true;
    expect(await code(() => vault.unlock())).toBe('cancelled');
    expect(vault.isUnlocked()).toBe(false);
  });

  it('says a passkey that gives no output at unlock gives none, and a credential it never made is not its own', async () => {
    const { vault, passkeys } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    vault.lock();
    passkeys.state.mode = 'none';
    expect(await code(() => vault.unlock())).toBe('no-prf');
    passkeys.state.mode = 'create';
    passkeys.state.answerWith = 'bm90LW1pbmU';
    expect(await code(() => vault.unlock())).toBe('cancelled');
  });

  it('is unsupported, not a crash, with no passkeys in the browser', async () => {
    const vault = deviceVault({
      appId: 'notes',
      appName: 'Notes',
      storage: memoryStorage(),
      rpId: 'notes.example.test',
    });
    const result = await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    expect(result.passkeyError?.code).toBe('unsupported');
    expect(vault.isUnlocked()).toBe(true);
  });
});

describe('what opens a vault, changed', () => {
  it('adds a passkey to an open vault after the passphrase is shown again, and it opens it', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE });
    expect(await code(() => vault.addPasskey('iPad', { passphrase: 'not the passphrase' }))).toBe(
      'wrong-passphrase',
    );
    expect(await vault.listPasskeys()).toEqual([]);
    await vault.addPasskey('iPad', { passphrase: PASSPHRASE });
    await vault.put('k', 'kept');
    vault.lock();
    await vault.unlock();
    expect(await vault.get('k')).toBe('kept');
  });

  it('adds a passkey after another passkey is used to prove, when no passphrase is given', async () => {
    const { vault, passkeys } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    await vault.addPasskey('iPad');
    expect(passkeys.calls.get).toHaveLength(1);
    expect(await vault.listPasskeys()).toHaveLength(2);
  });

  it('leaves the vault as it was when a passkey is refused on the way', async () => {
    const { vault, passkeys } = make('none');
    await vault.create({ passphrase: PASSPHRASE });
    expect(await code(() => vault.addPasskey('iPad', { passphrase: PASSPHRASE }))).toBe('no-prf');
    expect(await vault.listPasskeys()).toEqual([]);
    passkeys.state.cancelNext = true;
    expect(await code(() => vault.addPasskey('iPad', { passphrase: PASSPHRASE }))).toBe(
      'cancelled',
    );
    expect(await vault.listPasskeys()).toEqual([]);
  });

  it('removes a passkey, which then cannot open the vault; the passphrase still does', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    const [only] = await vault.listPasskeys();
    expect(await code(() => vault.removePasskey('bm90LW1pbmU', { passphrase: PASSPHRASE }))).toBe(
      'unknown-passkey',
    );
    expect(
      await code(() =>
        vault.removePasskey(only?.credentialId ?? '', { passphrase: 'nope nope nope nope' }),
      ),
    ).toBe('wrong-passphrase');
    await vault.removePasskey(only?.credentialId ?? '', { passphrase: PASSPHRASE });
    expect(await vault.listPasskeys()).toEqual([]);
    vault.lock();
    expect(await code(() => vault.unlock())).toBe('no-passkey');
    await vault.unlockWithPassphrase(PASSPHRASE);
  });

  it('changes the passphrase on proof of a passkey, and a passkey still opens the vault', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    await vault.changePassphrase('another long passphrase');
    vault.lock();
    await vault.unlock();
    vault.lock();
    await vault.unlockWithPassphrase('another long passphrase');
  });

  it('never leaves the vault with no way in: the passphrase cannot be removed', async () => {
    const { vault } = make();
    await vault.create({ passphrase: PASSPHRASE, passkey: { label: 'iPhone' } });
    expect(Object.keys(vault)).not.toContain('removePassphrase');
    const [only] = await vault.listPasskeys();
    await vault.removePasskey(only?.credentialId ?? '', { passphrase: PASSPHRASE });
    vault.lock();
    await vault.unlockWithPassphrase(PASSPHRASE);
  });

  it('does not change what opens the vault if the vault locked while it was asking', async () => {
    const { vault, storage } = make();
    await vault.create({ passphrase: PASSPHRASE });
    const before = JSON.stringify(await storage.readMeta());
    const pending = vault.addPasskey('iPad', { passphrase: PASSPHRASE });
    vault.lock();
    expect(await code(() => pending)).toBe('locked');
    expect(JSON.stringify(await storage.readMeta())).toBe(before);
  });
});
