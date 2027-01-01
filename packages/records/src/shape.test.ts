import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { newId } from './ids.js';
import { bookKeys, newKeyring } from './keyring.js';
import { sealRecord } from './record.js';
import { looksSealed, recordTarget } from './shape.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

const at = '2026-12-24T09:30:00.000Z';

describe('a sealed record, seen from outside', () => {
  it('looks like itself, at every size, and like no other', async () => {
    const book = newId();
    const keys = await bookKeys('ledger', newKeyring(), book);
    for (const note of ['', 'x'.repeat(300), 'x'.repeat(5000), 'x'.repeat(65_000)]) {
      const { id, version, body } = await sealRecord(
        keys,
        { id: newId(), version: 7 },
        { k: 'entry', f: 1, at, note },
      );
      expect(looksSealed(recordTarget('ledger', book, id, version), body)).toBe(true);
      expect(looksSealed(recordTarget('ledger', book, id, 6), body)).toBe(false);
      expect(looksSealed(recordTarget('tally', book, id, version), body)).toBe(false);
      expect(looksSealed(recordTarget('ledger', book, newId(), version), body)).toBe(false);
      expect(looksSealed(recordTarget('ledger', newId(), id, version), body)).toBe(false);
      expect(looksSealed(recordTarget('ledger', book, id, version), body.slice(1))).toBe(false);
      // One byte off a step would say how long the note is.
      expect(looksSealed(recordTarget('ledger', book, id, version), body.slice(0, -1))).toBe(false);
    }
    expect(looksSealed(recordTarget('ledger', book, newId(), 1), new Uint8Array())).toBe(false);
  });
});

describe('the server', () => {
  it('uses nothing that opens a record', () => {
    const files = readdirSync(new URL('server/', import.meta.url)).filter(
      (name) => !name.endsWith('.test.ts'),
    );
    expect(files).toContain('store.ts');
    for (const file of [...files.map((name) => `server/${name}`), 'shape.ts', 'bytes.ts'])
      for (const [, from] of readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(
        /(?:from|import\() ?'([^']+)'/g,
      ))
        expect(
          ['drizzle-orm', './store.js', './news.js', './bytes.js', '../shape.js', '../bytes.js'],
          `${file} uses ${from}`,
        ).toContain(from);
  });
});

describe('the name of an app', () => {
  it('is a short word, so that it cannot be taken for a part of something else', () => {
    for (const wrong of ['', 'Ledger', 'a/b', 'a|b', 'a b', 'x'.repeat(33)])
      expect(() => recordTarget(wrong, newId(), newId(), 1), wrong).toThrow(TypeError);
  });
});
