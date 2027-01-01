import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toBase64url } from './bytes.js';
import { Device, stampOf } from './device.js';
import { newId } from './ids.js';
import { type BookKeys, bookKeys, type Keyring, newKeyring } from './keyring.js';
import { type Change, OpenBook } from './open.js';
import { IN_NOTE, openNote, sealNote } from './past.js';
import type { Content, StoredRecord } from './record.js';
import { CHANGE, changeOf, openSigned, sealSigned, type Signer } from './sign.js';

vi.setConfig({ testTimeout: 30_000 });

const AT = '2026-12-24T09:30:00.000Z';
const APP = 'tally';
/** Ten more changes than one note holds. */
const NOTES = 26;
const ROUNDS = 11;
const PAST = NOTES * (ROUNDS - 1);

let keyring: Keyring;
let keys: BookKeys;
let signer: Signer;
let written: string;
let device: Device;
let clock: number;
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  clock = Date.parse(AT);
  keyring = newKeyring();
  keys = await bookKeys(APP, keyring, newId());
  const pair = (await crypto.subtle.generateKey('Ed25519', false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  signer = { member: newId(), key: pair.privateKey };
  written = toBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  device = await Device.open('book');
  await device.keep({
    person: { id: 'sama', name: 'Sama', email: 'sama@example.com' },
    appKey: keys.ids,
    book: keys.book,
    keyring: '',
    seq: 0,
  });
});
afterEach(() => vi.restoreAllMocks());

const open = (pastWhenAsked = true, with_ = keys) =>
  OpenBook.open(device, with_, {
    now: () => (clock += 1000),
    signing: { signer, keysOf: (by) => (by === signer.member ? [written] : []), pastWhenAsked },
  });
const note = (id: string, text: string): Change => ({ id, content: { k: 'note', f: 1, text } });
/** The server has everything that waits. */
const sent = async (book: OpenBook) => {
  for (const { n } of (await device.read([])).waiting) await device.settle(n);
  await book.refresh();
};
/** A book with a past, as a device of before this option has it. */
async function withPast() {
  const ids = Array.from({ length: NOTES }, newId);
  const book = await open(false);
  for (let round = 1; round <= ROUNDS; round += 1)
    await book.change(() => ids.map((id) => note(id, `${round}`)));
  await sent(book);
  return ids;
}
const kinds = (book: OpenBook) => new Set([...book.records.values()].map(({ k }) => k));
const texts = async (book: OpenBook, id: string) => {
  const { versions, whole } = await book.history(id);
  return [whole, ...versions.map(({ content }) => content.text)];
};
const EVERY = [true, ...Array.from({ length: ROUNDS }, (_, i) => `${ROUNDS - i}`)];
/** Opens the book and says how many seals and signatures that took. */
async function counted(asked = true) {
  const opens = vi.spyOn(crypto.subtle, 'decrypt');
  const checks = vi.spyOn(crypto.subtle, 'verify');
  const book = await open(asked);
  const count = { opens: opens.mock.calls.length, checks: checks.mock.calls.length };
  opens.mockRestore();
  checks.mockRestore();
  return { book, ...count };
}
const changesOf = async (of: string) => {
  const found: StoredRecord[] = [];
  for (const record of (await device.read()).records) {
    const { content } = await openSigned(keys, record);
    if (content.k === CHANGE && content.of === of) found.push(record);
  }
  return found;
};
/** Puts a record in the store whatever is there, as somebody who can write to the disk could. */
const overwrite = (record: StoredRecord) =>
  new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('book', 1);
    request.onsuccess = () => {
      const tx = request.result.transaction('records', 'readwrite');
      tx.objectStore('records').put(record);
      tx.oncomplete = () => {
        request.result.close();
        resolve();
      };
      tx.onabort = () => reject(tx.error);
    };
  });
const flipped = (record: StoredRecord, at: number): StoredRecord => {
  const body = record.body.slice();
  const place = at < 0 ? body.length + at : at;
  body[place] = (body[place] ?? 0) ^ 1;
  return { ...record, body };
};

describe('what was before, opened only when asked for', () => {
  it('is noted the first time, also of a store from before, and left closed from then on', async () => {
    const ids = await withPast();
    expect(await device.notes()).toEqual([]);

    const first = await counted();
    expect(first).toMatchObject({ opens: NOTES + PAST, checks: NOTES });
    expect(await device.notes()).toHaveLength(1);
    // What is no full note is opened again; the one more is the note.
    const second = await counted();
    expect(second).toMatchObject({ opens: NOTES + (PAST - IN_NOTE) + 1, checks: NOTES });
    for (const { book } of [first, second]) {
      expect(kinds(book)).toEqual(new Set(['note']));
      expect(book.records.size).toBe(NOTES);
      expect(book.unproven.size + book.broken.size).toBe(0);
      for (const id of ids) expect(await texts(book, id)).toEqual(EVERY);
    }
    expect(await device.notes()).toHaveLength(1);
  });

  it('is opened and among the records, as ever, for an app that does not ask for this', async () => {
    const [id = ''] = await withPast();
    await open();
    const { book, opens, checks } = await counted(false);
    expect([opens, checks]).toEqual([NOTES + PAST, NOTES + PAST]);
    expect(kinds(book)).toEqual(new Set(['note', CHANGE]));
    expect(await texts(book, id)).toEqual(EVERY);
  });

  it('is written and found while it waits, and the book says what each was changed from', async () => {
    const [id = ''] = await withPast();
    const book = await open();
    await book.change(() => [note(id, 'new')]);
    expect(kinds(book)).toEqual(new Set(['note']));
    const [batch] = book.queued();
    expect(batch?.records).toMatchObject([{ id, from: { text: `${ROUNDS}` } }]);
    expect(await texts(book, id)).toEqual([true, 'new', ...EVERY.slice(1)]);
    await sent(book);
    expect(await texts(book, id)).toEqual([true, 'new', ...EVERY.slice(1)]);
    const [change] = await changesOf(id);
    await expect(book.change(() => [note(change?.id ?? '', 'x')])).rejects.toThrow(TypeError);
  });

  it('is found under older epochs, and notes under one that is not here are left', async () => {
    const [id = ''] = await withPast();
    const book = await open();
    await book.change(() => [note(id, 'waits')]);
    const newer = await bookKeys(
      APP,
      new Map([...keyring, [2, crypto.getRandomValues(new Uint8Array(32))]]),
      keys.book,
    );
    expect(await book.useKeys(newer)).toBe(true);
    expect(await texts(book, id)).toEqual([true, 'waits', ...EVERY.slice(1)]);
    await sent(book);
    const again = await open(true, newer);
    expect(await texts(again, id)).toEqual([true, 'waits', ...EVERY.slice(1)]);
    expect(again.broken.size).toBe(0);

    await device.note(keys.book, [await sealNote(newer, [])]);
    await open();
    expect(await device.notes()).toHaveLength(2);
  });
});

describe('a store that somebody tampered with', () => {
  it('hides no record with a note that the book did not write', async () => {
    const [id = ''] = await withPast();

    const [record] = (await device.read([id])).records;
    if (!record) throw new Error('none');
    const entry = [id, { stamp: stampOf(record), of: newId(), version: 2 }] as const;
    const stranger = await bookKeys(APP, newKeyring(), keys.book);
    const elsewhere = await bookKeys(APP, keyring, newId());
    const forged = [await sealNote(stranger, [entry]), await sealNote(elsewhere, [entry])];
    await device.note(keys.book, forged);
    const book = await open();
    expect(book.records.get(id)?.text).toBe(`${ROUNDS}`);
    const left = (await device.notes()).map((each) => each.id);
    for (const each of forged) expect(left).not.toContain(each.id);
    // What does hide one is only the book's own word on that very version.
    await device.note(keys.book, [await sealNote(keys, [entry])]);
    expect((await open()).records.has(id)).toBe(false);
    await book.change(() => [note(id, 'next')]);
    await sent(book);
    expect((await open()).records.get(id)?.text).toBe('next');
  });

  it('says at once that a record does not open if its end was changed, and else when it is asked for', async () => {
    const [one = '', two = ''] = await withPast();
    await open();
    const noted = new Set<string>();

    for (const each of await device.notes())
      for (const [id] of (await openNote(keys, each)) ?? []) noted.add(id);
    const [end] = (await changesOf(one)).filter(({ id }) => noted.has(id));
    const [middle] = (await changesOf(two)).filter(({ id }) => noted.has(id));
    if (!end || !middle) throw new Error('none');
    await overwrite(flipped(end, -1));
    await overwrite(flipped(middle, -40));

    const book = await open();
    expect([...book.broken]).toEqual([end.id]);
    expect((await book.history(one)).whole).toBe(false);
    expect((await book.history(two)).whole).toBe(false);
    expect(book.broken).toEqual(new Set([end.id, middle.id]));
    expect(book.records.size).toBe(NOTES);
  });

  it('is believed about what was before only as far as it is signed', async () => {
    const id = newId();
    const book = await open();
    await book.change(() => [note(id, 'one')]);
    await sent(book);
    const [record] = (await device.read([id])).records;
    if (!record) throw new Error('none');
    const was = { content: (await openSigned(keys, record)).content };
    const first = await sealSigned(keys, { id, version: 1 }, was.content, signer);
    const next = { k: 'note', f: 1, at: AT, text: 'two' };
    const now = await sealSigned(keys, { id, version: 2 }, next, signer);
    const change = changeOf(id, 2, AT, { ...was, proof: first.proof }) as Content;
    const stranger = (await crypto.subtle.generateKey('Ed25519', false, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    // In the name of whoever made the change, with another key.
    const place = { id: newId(), version: 1 };
    const false_ = await sealSigned(keys, place, change, { ...signer, key: stranger.privateKey });
    await device.merge([now.record, false_.record]);

    const asked = await open();
    expect(asked.unproven.size).toBe(0);
    expect(await texts(asked, id)).toEqual([false, 'two']);
    const eager = await open(false);
    expect([...eager.unproven]).toEqual([place.id]);
    expect(await texts(eager, id)).toEqual([false, 'two']);
    // The same with the right signature is taken.
    await device.merge([
      (await sealSigned(keys, { id: newId(), version: 1 }, change, signer)).record,
    ]);
    expect(await texts(await open(), id)).toEqual([true, 'two', 'one']);
  });

  it('tells of a second version of what was before, which nobody may write', async () => {
    const [id = ''] = await withPast();
    await open();
    const [change] = await changesOf(id);
    if (!change) throw new Error('none');
    const { content } = await openSigned(keys, change);
    const again = await sealSigned(keys, { id: change.id, version: 2 }, content, signer);
    await device.merge([again.record]);
    const book = await open();
    expect([...book.unproven]).toEqual([change.id]);
    expect((await book.history(id)).whole).toBe(false);
  });
});

describe('notes', () => {
  it('that two tabs both wrote are not kept twice', async () => {
    await withPast();
    const [one, two] = await Promise.all([open(), open()]);
    expect(await device.notes()).toHaveLength(2);
    expect([one.records.size, two.records.size]).toEqual([NOTES, NOTES]);
    await open();
    expect(await device.notes()).toHaveLength(1);
    expect((await counted()).opens).toBeLessThan(NOTES + PAST);
  });

  it('are not written to a store that was emptied or holds another book', async () => {
    const made = await sealNote(keys, []);
    await device.note(newId(), [made]);
    expect(await device.notes()).toEqual([]);
    await device.note(keys.book, [made]);
    await device.clear();
    expect(await device.notes()).toEqual([]);
    await device.note(keys.book, [made]);
    expect(await device.notes()).toEqual([]);
  });

  it('that cannot be written keep no book shut', async () => {
    await withPast();
    vi.spyOn(device, 'note').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    const book = await open();
    expect(book.records.size).toBe(NOTES);
  });

  it('fit in one sealed value, however long a stamp and a version get', async () => {
    const stamp = `1:${Array.from({ length: 16 }, () => 255).join()}`;
    const full = Array.from(
      { length: IN_NOTE },
      () => [newId(), { stamp, of: newId(), version: 0xffffffff }] as const,
    );
    expect((await sealNote(keys, full)).body.length).toBeLessThan(64 * 1024);
  });
});
