import { describe, expect, it } from 'vitest';
import { fromBase64Url, encodeFields } from '../bytes';
import {
  decryptRoot,
  deriveWorkingKeys,
  encryptRoot,
  importRoot,
  openRecord,
  openRoot,
  passkeyWrappingKey,
  passphraseLongEnough,
  passphraseWrappingKey,
  recordId,
  sealRecord,
  type WrapContext,
} from '../crypto';
import { DeviceVaultError } from '../errors';

const bytes = (text: string) => fromBase64Url(text) as Uint8Array;

// Frozen: made once by the code under test with these inputs. A change that cannot open them has changed a format that is on
// people's devices, and needs a new version, not a new vector (RFC 0012 §2).
const VECTOR = {
  vaultId: 'EBESExQVFhcYGRobHB0eHw',
  root: 'QEFCQ0RFRkdISUpLTE1OT1BRUlNUVVZXWFlaW1xdXl8',
  salt: 'cHFyc3R1dnd4eXp7fH1-fw',
  prf: 'oKGio6SlpqeoqaqrrK2ur7CxsrO0tba3uLm6u7y9vr8',
  passphrase: 'correct horse battery staple',
  credentialId: 'Y3JlZGVudGlhbA',
  passphraseWrap: {
    iv: 'feD91YSOEgtWudu9',
    ct: 'fkNmTjj2ST2wULwkCR5eV9bHUQsqHlhKWZsalF39cW--Nw4n-1SP5kejdx1UyfWS',
  },
  passkeyWrap: {
    iv: 'IXmVVI9UgoUHrSqR',
    ct: 'LNAxxxUI7glpdLKHbo3Q7OsOzy_mVTDTnj70VrzL8Bao-0h89GujOzSNkkV32Jsq',
  },
  key: 'note:2026-12-10',
  recordId: 'AG7btYe57YE90eJyyNvTT__1nm-2CXnsz2z3o4bKm_c',
  record: {
    id: 'AG7btYe57YE90eJyyNvTT__1nm-2CXnsz2z3o4bKm_c',
    iv: 'j4o-B_Q0X1ha3Z9t',
    ct: 'IDYO5_pOg4f6OOrqCQOuCQyAHw4NNAkIZRZtd75Efs3pi4coVicb98lFKqPAfccYpQ5xZamDeMqo9lqVHJI9nDBd',
    v: 1 as const,
  },
};

const vaultId = bytes(VECTOR.vaultId);
const passphraseContext: WrapContext = { vaultId, kind: 'passphrase', credentialId: '' };
const passkeyContext: WrapContext = { vaultId, kind: 'passkey', credentialId: VECTOR.credentialId };

const code = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return error instanceof DeviceVaultError ? error.code : error;
  }
  return 'did not throw';
};

describe('the formats, frozen', () => {
  it('opens a passphrase wrap made once', async () => {
    const key = await passphraseWrappingKey(VECTOR.passphrase, bytes(VECTOR.salt), 600_000, [
      'decrypt',
    ]);
    expect(await decryptRoot(VECTOR.passphraseWrap, key, passphraseContext)).toEqual(
      bytes(VECTOR.root),
    );
  });

  it('opens a passkey wrap made once, from the PRF output alone', async () => {
    const key = await passkeyWrappingKey(bytes(VECTOR.prf), vaultId, VECTOR.credentialId, [
      'decrypt',
    ]);
    expect(await decryptRoot(VECTOR.passkeyWrap, key, passkeyContext)).toEqual(bytes(VECTOR.root));
  });

  it('derives the record id the vector holds, and opens the record sealed once', async () => {
    const keys = await deriveWorkingKeys(await importRoot(bytes(VECTOR.root)), vaultId);
    expect(await recordId(keys, VECTOR.key)).toBe(VECTOR.recordId);
    expect(await openRecord(keys, vaultId, VECTOR.record)).toEqual({
      k: VECTOR.key,
      v: { text: 'hello', n: 3 },
    });
  });
});

describe('wrapping the root', () => {
  const root = bytes(VECTOR.root);
  const wrapped = async () => {
    const key = await passkeyWrappingKey(bytes(VECTOR.prf), vaultId, VECTOR.credentialId, [
      'encrypt',
      'decrypt',
      'unwrapKey',
    ]);
    return { key, wrap: await encryptRoot(root, key, passkeyContext) };
  };

  it('round trips, and a second encryption of the same root is a different one', async () => {
    const { key, wrap } = await wrapped();
    expect(await decryptRoot(wrap, key, passkeyContext)).toEqual(root);
    const again = await encryptRoot(root, key, passkeyContext);
    expect(again.iv).not.toBe(wrap.iv);
    expect(again.ct).not.toBe(wrap.ct);
  });

  it('does not open for another vault, another kind, or another credential', async () => {
    const { key, wrap } = await wrapped();
    for (const other of [
      { ...passkeyContext, vaultId: bytes('AAECAwQFBgcICQoLDA0ODw') },
      { ...passkeyContext, kind: 'passphrase' as const },
      { ...passkeyContext, credentialId: 'b3RoZXI' },
    ]) {
      expect(await code(() => decryptRoot(wrap, key, other))).toBe('corrupt');
    }
  });

  it('does not open after a byte of it changes, or under another key', async () => {
    const { key, wrap } = await wrapped();
    const ct = fromBase64Url(wrap.ct) as Uint8Array;
    ct[0] = (ct[0] as number) ^ 1;
    const changed = { ...wrap, ct: Buffer.from(ct).toString('base64url') };
    expect(await code(() => decryptRoot(changed, key, passkeyContext))).toBe('corrupt');
    const stranger = await passkeyWrappingKey(
      new Uint8Array(32).fill(7),
      vaultId,
      VECTOR.credentialId,
      ['decrypt'],
    );
    expect(await code(() => decryptRoot(wrap, stranger, passkeyContext))).toBe('corrupt');
  });

  it('is opened inside WebCrypto as a key that cannot be exported', async () => {
    const { key, wrap } = await wrapped();
    const opened = await openRoot(wrap, key, passkeyContext);
    expect(opened.extractable).toBe(false);
    expect(opened.algorithm.name).toBe('HKDF');
    await expect(crypto.subtle.exportKey('raw', opened)).rejects.toThrow();
  });

  it('refuses a wrap whose pieces are not what a wrap is', async () => {
    const { key } = await wrapped();
    expect(await code(() => decryptRoot({ iv: '!', ct: '!' }, key, passkeyContext))).toBe(
      'corrupt',
    );
    expect(await code(() => openRoot({ iv: 'AAAA', ct: 'AAAA' }, key, passkeyContext))).toBe(
      'corrupt',
    );
  });

  it('overwrites a PRF output once the key is made', async () => {
    const prf = bytes(VECTOR.prf).slice();
    await passkeyWrappingKey(prf, vaultId, VECTOR.credentialId, ['encrypt']);
    expect(prf.every((byte) => byte === 0)).toBe(true);
  });
});

describe('records', () => {
  const keysFor = async (root = bytes(VECTOR.root), id = vaultId) =>
    deriveWorkingKeys(await importRoot(root), id);

  it('round trips any JSON, with the key inside the ciphertext and a keyed hash for an id', async () => {
    const keys = await keysFor();
    const record = await sealRecord(keys, vaultId, 'note:1', { a: [1, 'two', null] });
    expect(record.id).not.toContain('note');
    expect(JSON.stringify(record)).not.toContain('note:1');
    expect(await openRecord(keys, vaultId, record)).toEqual({
      k: 'note:1',
      v: { a: [1, 'two', null] },
    });
  });

  it('writes the same value twice as two different records of one id', async () => {
    const keys = await keysFor();
    const one = await sealRecord(keys, vaultId, 'k', 'same');
    const two = await sealRecord(keys, vaultId, 'k', 'same');
    expect(two.id).toBe(one.id);
    expect(two.iv).not.toBe(one.iv);
    expect(two.ct).not.toBe(one.ct);
  });

  it('has a different id for each key, and for each vault', async () => {
    const keys = await keysFor();
    expect(await recordId(keys, 'a')).not.toBe(await recordId(keys, 'b'));
    const other = await keysFor(bytes(VECTOR.root), bytes('AAECAwQFBgcICQoLDA0ODw'));
    expect(await recordId(other, 'a')).not.toBe(await recordId(keys, 'a'));
  });

  it('does not open under another vault, a moved id, a changed byte, or another root', async () => {
    const keys = await keysFor();
    const record = await sealRecord(keys, vaultId, 'k', 'secret');
    const otherId = bytes('AAECAwQFBgcICQoLDA0ODw');
    expect(await code(() => openRecord(keys, otherId, record))).toBe('corrupt');
    expect(await code(() => openRecord(keys, vaultId, { ...record, id: 'bW92ZWQ' }))).toBe(
      'corrupt',
    );
    const ct = fromBase64Url(record.ct) as Uint8Array;
    ct[3] = (ct[3] as number) ^ 1;
    expect(
      await code(() =>
        openRecord(keys, vaultId, { ...record, ct: Buffer.from(ct).toString('base64url') }),
      ),
    ).toBe('corrupt');
    const stranger = await keysFor(new Uint8Array(32).fill(9));
    expect(await code(() => openRecord(stranger, vaultId, record))).toBe('corrupt');
  });

  it('refuses what JSON cannot hold, and a record of another version', async () => {
    const keys = await keysFor();
    await expect(sealRecord(keys, vaultId, 'k', undefined)).rejects.toThrow(TypeError);
    const record = await sealRecord(keys, vaultId, 'k', 1);
    expect(await code(() => openRecord(keys, vaultId, { ...record, v: 2 as unknown as 1 }))).toBe(
      'corrupt',
    );
  });
});

describe('the encoding of associated data', () => {
  it('never reads two different field lists alike', () => {
    expect(encodeFields('l', 'ab', 'c')).not.toEqual(encodeFields('l', 'a', 'bc'));
  });
});

describe('the passphrase', () => {
  it('needs fourteen characters after normalising, counted as people count them', () => {
    expect(passphraseLongEnough('1234567890123')).toBe(false);
    expect(passphraseLongEnough('12345678901234')).toBe(true);
    expect(passphraseLongEnough('😀'.repeat(14))).toBe(true);
    expect(passphraseLongEnough('😀'.repeat(13))).toBe(false);
  });

  it('gives one key to text that normalises alike', async () => {
    const salt = bytes(VECTOR.salt);
    const wrap = await encryptRoot(
      bytes(VECTOR.root),
      await passphraseWrappingKey('é-and-more-text', salt, 1000, ['encrypt']),
      passphraseContext,
    );
    const composed = await passphraseWrappingKey('é-and-more-text', salt, 1000, ['decrypt']);
    expect(await decryptRoot(wrap, composed, passphraseContext)).toEqual(bytes(VECTOR.root));
  });
});
