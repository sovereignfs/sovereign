import { createDecipheriv, createHmac, hkdfSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fromBase64url, toBase64url, utf8 } from './bytes.js';
import examples from './examples.json' with { type: 'json' };
import { madeId, newId } from './ids.js';
import { bookKeys, type Keyring, newKeyring, unwrapKeyring, wrapKeyring } from './keyring.js';
import { type Content, NotARecord, openRecord, sealRecord } from './record.js';
import { DoesNotOpen, seal } from './seal.js';
import { isUuid, paddedSize } from './shape.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

const at = '2026-12-24T09:30:00.000Z';
const coffee: Content = {
  k: 'entry',
  f: 1,
  at,
  day: '2026-12-24',
  payee: 'Café Nord',
  amount: 340,
};
const appKey = () =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const app = 'ledger';
const book = newId();
const twoEpochs = (): Keyring =>
  new Map([
    [1, crypto.getRandomValues(new Uint8Array(32))],
    [2, crypto.getRandomValues(new Uint8Array(32))],
  ]);

describe('a record', () => {
  it('comes back as it was written, and is stored in 655 bytes when it is an ordinary entry', async () => {
    const keys = await bookKeys(app, newKeyring(), book);
    const entry = { ...coffee, note: 'x'.repeat(200) };
    const stored = await sealRecord(keys, { id: newId(), version: 1 }, entry);
    expect(await openRecord(keys, stored)).toEqual(entry);
    expect(stored.body.length).toBe(655);
    expect(Buffer.from(stored.body).includes('Nord')).toBe(false);
  });

  it('opens only as itself: not as another record, version, epoch or book', async () => {
    const keyring = twoEpochs();
    const keys = await bookKeys(app, keyring, book);
    const stored = await sealRecord(keys, { id: newId(), version: 2 }, coffee);
    expect(stored.epoch).toBe(2);
    for (const other of [
      { ...stored, id: newId() },
      { ...stored, version: 1 },
      { ...stored, version: 3 },
      { ...stored, epoch: 1 },
      { ...stored, epoch: 3 },
      { ...stored, id: stored.id.toUpperCase() },
    ])
      await expect(openRecord(keys, other)).rejects.toThrow(DoesNotOpen);
    // The same keyring in another book, which is what a book is that moved to another server.
    await expect(openRecord(await bookKeys(app, keyring, newId()), stored)).rejects.toThrow(
      DoesNotOpen,
    );
    // The same keyring and book, in another app.
    await expect(openRecord(await bookKeys('tally', keyring, book), stored)).rejects.toThrow(
      DoesNotOpen,
    );
    await expect(openRecord(await bookKeys(app, newKeyring(), book), stored)).rejects.toThrow(
      DoesNotOpen,
    );
    expect(await openRecord(keys, stored)).toEqual(coffee);
  });

  it('is still opened after a new epoch', async () => {
    const keyring = newKeyring();
    const old = await sealRecord(
      await bookKeys(app, keyring, book),
      { id: newId(), version: 1 },
      coffee,
    );
    const later = new Map([...keyring, [2, crypto.getRandomValues(new Uint8Array(32))] as const]);
    expect(await openRecord(await bookKeys(app, later, book), old)).toEqual(coffee);
  });

  it('is padded to a step, so its size says little', async () => {
    const steps = [
      [0, 256],
      [252, 256],
      [253, 512],
      [508, 512],
      [509, 1024],
      [2044, 2048],
      [4092, 4096],
      [4093, 8192],
      [65_532, 65_536],
      [65_533, 69_632],
    ] as const;
    for (const [length, step] of steps) expect(paddedSize(length), `${length}`).toBe(step);
    const keys = await bookKeys(app, newKeyring(), book);
    const size = async (note: string) =>
      (await sealRecord(keys, { id: newId(), version: 1 }, { ...coffee, note })).body.length;
    expect(await size('')).toBe(await size('a longer note that says more'));
    await size('x'.repeat(65_000));
    await expect(size('x'.repeat(66_000))).rejects.toThrow(NotARecord);
  });

  it('is not written without what every record has', async () => {
    const keys = await bookKeys(app, newKeyring(), book);
    const write = (content: unknown, id = newId(), version = 1) =>
      sealRecord(keys, { id, version }, content as Content);
    for (const wrong of [
      {},
      [],
      null,
      { ...coffee, k: '' },
      { ...coffee, k: undefined },
      { ...coffee, f: 0 },
      { ...coffee, f: 1.5 },
      { ...coffee, at: 'yesterday' },
      { ...coffee, at: '2026-13-24T09:30:00.000Z' },
    ])
      await expect(write(wrong)).rejects.toThrow(NotARecord);
    await expect(write(coffee, 'not-an-id')).rejects.toThrow(NotARecord);
    for (const version of [0, -1, 1.5, 2 ** 32])
      await expect(write(coffee, newId(), version)).rejects.toThrow(NotARecord);
  });

  it('is refused when what is inside is not a record, though the key is right', async () => {
    const keys = await bookKeys(app, newKeyring(), book);
    const id = newId();
    const key = keys.records.get(1);
    if (!key) throw new Error('no key');
    const inside = (text: string, length = text.length, size = 256, last = 0) => {
      const bytes = new Uint8Array(size);
      new DataView(bytes.buffer).setUint32(0, length);
      bytes.set(utf8(text), 4);
      if (last) bytes[size - 1] = last;
      return bytes;
    };
    const good = JSON.stringify(coffee);
    const opened = async (bytes: Uint8Array<ArrayBuffer>) =>
      openRecord(keys, {
        id,
        version: 1,
        epoch: 1,
        body: await seal(key, { id: `ledger/${book}/${id}`, version: 1 }, bytes),
      });
    expect(await opened(inside(good, utf8(good).length))).toEqual(coffee);
    for (const wrong of [
      inside('{"k":"entry"}'),
      inside('not json'),
      inside('[]'),
      inside(good, utf8(good).length, 256, 7),
      inside(good, utf8(good).length, 512),
      inside(good, 5000),
      new Uint8Array(3),
    ])
      await expect(opened(wrong)).rejects.toThrow(DoesNotOpen);
  });
});

describe("a book's keyring", () => {
  const owner = { app, person: 'a-person', book };

  it('is opened by the app key it was wrapped with, for that person and book only', async () => {
    const key = await appKey();
    const keyring = twoEpochs();
    const wrapped = await wrapKeyring(key, keyring, owner);
    expect(await unwrapKeyring(key, wrapped, owner)).toEqual(keyring);
    for (const bytes of keyring.values()) expect(wrapped).not.toContain(toBase64url(bytes));

    await expect(unwrapKeyring(await appKey(), wrapped, owner)).rejects.toThrow(DoesNotOpen);
    for (const other of [
      { ...owner, app: 'tally' },
      { ...owner, person: 'another' },
      { ...owner, book: newId() },
    ])
      await expect(unwrapKeyring(key, wrapped, other)).rejects.toThrow(DoesNotOpen);
    const changed = wrapped.slice(0, -4) + (wrapped.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    for (const wrong of ['', 'bk1', 'bk2' + wrapped.slice(3), `${wrapped}.x`, changed])
      await expect(unwrapKeyring(key, wrong, owner)).rejects.toThrow(DoesNotOpen);
  });

  it('is never used without its first epoch, which ids are made with', async () => {
    const key = await appKey();
    const wrapped = await wrapKeyring(
      key,
      new Map([[2, crypto.getRandomValues(new Uint8Array(32))]]),
      owner,
    );
    await expect(unwrapKeyring(key, wrapped, owner)).rejects.toThrow(DoesNotOpen);
  });

  it('gives keys that no script can read back', async () => {
    const { records, ids } = await bookKeys(app, twoEpochs(), book);
    for (const key of [...records.values(), ids]) {
      expect(key.extractable).toBe(false);
      await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
    }
  });
});

describe('an id', () => {
  it('that is made from something is the same on every device, and after moving to another server', async () => {
    const keyring = newKeyring();
    const here = await bookKeys(app, keyring, book);
    const there = await bookKeys(
      app,
      new Map([...keyring, [2, crypto.getRandomValues(new Uint8Array(32))] as const]),
      newId(),
    );
    const id = await madeId(here.ids, 'repeating', 'x', '2026-12-24');
    expect(await madeId(there.ids, 'repeating', 'x', '2026-12-24')).toBe(id);
    expect(isUuid(id)).toBe(true);
    expect(id[14]).toBe('8');
    // Another book's key gives another, so nobody without the key can try dates.
    const other = await bookKeys(app, newKeyring(), book);
    expect(await madeId(other.ids, 'repeating', 'x', '2026-12-24')).not.toBe(id);
  });

  it('keeps its parts apart', async () => {
    const { ids } = await bookKeys(app, newKeyring(), book);
    const made = await Promise.all([
      madeId(ids, 'ab', 'c'),
      madeId(ids, 'a', 'bc'),
      madeId(ids, 'abc'),
      madeId(ids, 'a', 'b', 'c'),
      madeId(ids, '["ab","c"]'),
    ]);
    expect(new Set(made).size).toBe(5);
  });
});

/**
 * Records kept for ever. **A change that fails here would lock people out of what they wrote:** give the new format a number and go on opening this one.
 */
describe('the kept examples', () => {
  const keyring = new Map(
    Object.entries(examples.keyring).map(([epoch, key]) => [Number(epoch), fromBase64url(key)]),
  );

  it('still open, and their ids still come out the same', async () => {
    const keys = await bookKeys(app, keyring, examples.book);
    expect(examples.records.length).toBeGreaterThan(1);
    for (const { content, body, ...record } of examples.records)
      expect(await openRecord(keys, { ...record, body: fromBase64url(body) })).toEqual(content);
    for (const { parts, id } of examples.ids)
      expect(await madeId(keys.ids, ...(parts as [string, ...string[]]))).toBe(id);
    const appKey = await crypto.subtle.importKey(
      'raw',
      fromBase64url(examples.appKey),
      'AES-GCM',
      false,
      ['decrypt'],
    );
    const owner = { app, person: examples.person, book: examples.book };
    expect(await unwrapKeyring(appKey, examples.wrapped, owner)).toEqual(keyring);
  });

  it('are what the format says, worked out here a second time without the code above', () => {
    const derive = (key: Uint8Array, salt: Uint8Array, info: string) =>
      Buffer.from(hkdfSync('sha256', key, salt, info, 32));
    for (const { id, version, epoch, body, content } of examples.records) {
      const bytes = Buffer.from(body, 'base64url');
      const name = Buffer.from(`ledger/${examples.book}/${id}`);
      const start = Buffer.alloc(15);
      start.write('SVE1');
      start.writeUInt8(1, 4);
      start.writeUInt32BE(65_536, 5);
      start.writeUInt32BE(version, 9);
      start.writeUInt16BE(name.length, 13);
      const length = 15 + name.length + 32;
      expect(bytes.subarray(0, length - 32).equals(Buffer.concat([start, name]))).toBe(true);
      const book = derive(
        keyring.get(epoch) ?? Buffer.alloc(0),
        Buffer.alloc(0),
        `ledger:record-key:v1|${examples.book}`,
      );
      const key = derive(book, bytes.subarray(length - 32, length), 'sovereign/1/content');
      const cipher = createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from('000000000000000000000001', 'hex'),
      );
      cipher.setAAD(bytes.subarray(0, length));
      cipher.setAuthTag(bytes.subarray(-16));
      const plain = Buffer.concat([cipher.update(bytes.subarray(length, -16)), cipher.final()]);
      const text = plain.subarray(4, 4 + plain.readUInt32BE(0)).toString('utf8');
      expect(JSON.parse(text)).toEqual(content);
    }
    const ids = derive(keyring.get(1) ?? Buffer.alloc(0), Buffer.alloc(0), 'ledger:id-key:v1');
    for (const { parts, id } of examples.ids) {
      const mac = createHmac('sha256', ids).update(JSON.stringify(parts)).digest('hex');
      const plain = id.replaceAll('-', '');
      // All but the two characters that mark it as a UUID of version 8.
      expect(plain.slice(0, 12) + plain.slice(13, 16) + plain.slice(17)).toBe(
        mac.slice(0, 12) + mac.slice(13, 16) + mac.slice(17, 32),
      );
    }
  });
});
