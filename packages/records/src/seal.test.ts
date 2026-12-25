import { decryptBytes, encryptBytes, importDocumentKey } from '@sovereignfs/sdk/keys';
import { describe, expect, it, vi } from 'vitest';
import { utf8 } from './bytes.js';
import { DoesNotOpen, open, seal, sealingKey } from './seal.js';
import { MAX_SEALED_CONTENT } from './shape.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

const random = (length: number) => {
  const bytes = new Uint8Array(length);
  for (let at = 0; at < length; at += 65_536)
    crypto.getRandomValues(bytes.subarray(at, Math.min(at + 65_536, length)));
  return bytes;
};
const target = { id: 'ledger/a book/a record', version: 3 };
const theirs = { documentId: target.id, version: target.version };
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('one sealed value', () => {
  it.each([0, 1, 508, 4096, MAX_SEALED_CONTENT])(
    "of %i bytes is opened by the suite's own call, and the other way round",
    async (length) => {
      const raw = random(32);
      const content = random(length);
      const ours = await sealingKey(raw);
      const suites = await importDocumentKey(raw.slice());
      const sealed = await seal(ours, target, content);
      expect(hex(await decryptBytes(suites, theirs, sealed))).toBe(hex(content));
      const other = Uint8Array.from(await encryptBytes(suites, theirs, content));
      expect(other.length).toBe(sealed.length);
      expect(hex(await open(ours, target, other))).toBe(hex(content));
    },
  );

  it('is another each time, for the same content', async () => {
    const key = await sealingKey(random(32));
    const made = await Promise.all([1, 2, 3].map(() => seal(key, target, utf8('the same'))));
    expect(new Set(made.map(hex)).size).toBe(3);
  });

  it('does not open with any one byte changed, cut short or made longer', async () => {
    const key = await sealingKey(random(32));
    const sealed = await seal(key, target, utf8('12.50'));
    for (let i = 0; i < sealed.length; i += 1) {
      const changed = sealed.slice();
      changed[i] = (changed[i] ?? 0) ^ 1;
      await expect(open(key, target, changed), `byte ${i}`).rejects.toThrow(DoesNotOpen);
    }
    for (const length of [0, 4, 20, sealed.length - 16, sealed.length - 1])
      await expect(open(key, target, sealed.slice(0, length))).rejects.toThrow(DoesNotOpen);
    const longer = new Uint8Array(sealed.length + 1);
    longer.set(sealed);
    await expect(open(key, target, longer)).rejects.toThrow(DoesNotOpen);
  });

  it('does not open as anything else, or with another key', async () => {
    const key = await sealingKey(random(32));
    const sealed = await seal(key, target, utf8('12.50'));
    for (const other of [
      { ...target, version: 2 },
      { ...target, version: 4 },
      { ...target, id: 'ledger/a book/a recorD' },
      { ...target, id: 'ledger/a book/a record ' },
    ])
      await expect(open(key, other, sealed)).rejects.toThrow(DoesNotOpen);
    await expect(open(await sealingKey(random(32)), target, sealed)).rejects.toThrow(DoesNotOpen);
  });

  it('is refused when it is too large, and a key of another length is no key', async () => {
    const key = await sealingKey(random(32));
    await expect(seal(key, target, random(MAX_SEALED_CONTENT + 1))).rejects.toThrow(/too large/);
    await expect(sealingKey(random(16))).rejects.toThrow(/32 bytes/);
  });
});
