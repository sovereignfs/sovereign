import { IDBFactory } from 'fake-indexeddb';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookServer, type BookServer } from './api.js';
import { toBase64url } from './bytes.js';
import { Device } from './device.js';
import { forgetPast } from './forget.js';
import { newId } from './ids.js';
import { type BookKeys, bookKeys, newKeyring } from './keyring.js';
import { type Change, DELETED, OpenBook } from './open.js';
import type { Content } from './record.js';
import { booksRoutes } from './server/http.js';
import type { RecordsDatabase } from './server/store.js';
import { CHANGE, openSigned, sealSigned, type Signer } from './sign.js';
import { sync } from './sync.js';
import { testDatabase } from './test-support.js';

vi.setConfig({ testTimeout: 30_000 });

const APP = 'tally';
const DAY = 86_400_000;
const START = Date.parse('2026-12-01T09:00:00.000Z');
const same = { state: 'same' };

let database: RecordsDatabase;
let close: () => void;
let keys: BookKeys;
let signer: Signer;
let written: string;
let clock: number;
let server: BookServer;
beforeAll(async () => {
  ({ database, close } = await testDatabase({ onePerPerson: false }));
});
afterAll(() => close());
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  clock = START;
  keys = await bookKeys(APP, newKeyring(), newId());
  const pair = (await crypto.subtle.generateKey('Ed25519', false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  signer = { member: newId(), key: pair.privateKey };
  written = toBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const routes = booksRoutes({ app: APP, onePerPerson: false, database: async () => database });
  server = bookServer(APP, async (path, init) => {
    const request = new Request(`https://tally.example.com${path as string}`, init);
    const { pathname } = new URL(request.url);
    const context = { request, person: { id: 'sama' } };
    if (pathname.endsWith('/records')) return routes.read(context);
    if (pathname.endsWith('/batches')) return routes.store(context);
    return init?.method === 'POST' ? routes.make(context) : routes.list(context);
  });
  await server.make({ id: keys.book, keyring: `bk1.${'n'.repeat(16)}.${'k'.repeat(80)}` });
});

async function open(name: string, pastWhenAsked: boolean, forgets = true) {
  const device = await Device.open(name);
  if (!(await device.kept()))
    await device.keep({
      person: { id: 'sama', name: 'Sama', email: 'sama@example.com' },
      appKey: keys.ids,
      book: keys.book,
      keyring: '',
      seq: 0,
    });
  return OpenBook.open(device, keys, {
    now: () => (clock += 1000),
    signing: {
      signer,
      keysOf: (by) => (by === signer.member ? [written] : []),
      pastWhenAsked,
      forgets,
    },
  });
}
const note = (id: string, text: string): Change => ({ id, content: { k: 'note', f: 1, text } });
const texts = async (book: OpenBook, id: string) =>
  (await book.history(id)).versions.map(({ content }) => content.text ?? content.k);
/** Everything that can be read of the book, with its keys, in what somebody holds of it. */
const readable = async (records: readonly Parameters<typeof openSigned>[1][]) =>
  JSON.stringify(await Promise.all(records.map(async (each) => openSigned(keys, each))));
const onServer = async () => (await server.read(keys.book, 0)).records;

describe.each([false, true])('what was before is forgotten (pastWhenAsked: %s)', (asked) => {
  it('on the server and every device, and only what is older', async () => {
    const [one, other] = [await open('one', asked), await open('other', asked)];
    const [id, gone] = [newId(), newId()];
    await one.change(() => [note(id, 'first words'), note(gone, 'thrown away')]);
    clock += DAY;
    await one.change(() => [note(id, 'second words'), { id: gone, content: DELETED }]);
    await sync(one, server);
    await sync(other, server);
    clock += 10 * DAY;
    await one.change(() => [note(id, 'third words')]);
    const before = new Date(clock - 7 * DAY);
    const count = async () => (await server.read(keys.book, 0)).count;

    expect(await forgetPast(one, server, before)).toEqual(same);
    const were = await count();
    expect(await readable(await onServer())).not.toMatch(/first words|thrown away/);
    // The change of today says what was there until today.
    expect(await readable(await onServer())).toContain('second words');
    expect(await sync(other, server)).toEqual(same);
    for (const book of [one, other]) {
      expect(await readable((await book.device.read()).records)).not.toMatch(/first|thrown/);
      expect(book.records.get(id)?.text).toBe('third words');
      expect(book.records.has(gone)).toBe(false);
      expect(book.unproven.size + book.broken.size).toBe(0);
      expect(await texts(book, id)).toEqual(['third words', 'second words']);
      expect((await book.history(id)).whole).toBe(false);
      expect(await texts(book, gone)).toEqual(['deleted']);
    }
    // Nothing is left to forget, and no record is gone.
    const sent = vi.spyOn(server, 'send');
    expect(await forgetPast(other, server, before)).toEqual(same);
    expect(sent).not.toHaveBeenCalled();
    expect(await count()).toBe(were);

    const again = await open('other', asked);
    expect(again.unproven.size + again.broken.size).toBe(0);
    await again.change(() => [note(id, 'fourth words')]);
    expect(await sync(again, server)).toEqual(same);
    expect(await texts(again, id)).toEqual(['fourth words', 'third words', 'second words']);
  });

  it('by two devices at once, and what one changed meanwhile without a network stands', async () => {
    const [one, other] = [await open('one', asked), await open('other', asked)];
    const id = newId();
    for (const text of ['a', 'b', 'c']) await one.change(() => [note(id, text)]);
    await sync(one, server);
    await sync(other, server);
    clock += 10 * DAY;
    const before = new Date(clock - DAY);
    await other.change(() => [note(id, 'mine')]);
    const both = await Promise.all([
      forgetPast(one, server, before),
      forgetPast(other, server, before),
    ]);
    expect(both).toEqual([same, same]);
    expect(await forgetPast(one, server, before)).toEqual(same);
    expect(await sync(other, server)).toEqual(same);
    for (const book of [one, other]) {
      expect(await texts(book, id)).toEqual(['mine', 'c']);
      expect(book.unproven.size + book.broken.size + book.waiting).toBe(0);
    }
  });

  it('only once it is sent, and not without a connection', async () => {
    const book = await open('one', asked);
    const id = newId();
    for (const text of ['a', 'b']) await book.change(() => [note(id, text)]);
    await sync(book, server);
    clock += 10 * DAY;
    vi.spyOn(server, 'send').mockRejectedValueOnce(new Error('broken'));
    await expect(forgetPast(book, server, new Date(clock))).rejects.toThrow('broken');
    expect(await texts(book, id)).toEqual(['b', 'a']);
    expect(await forgetPast(book, server, new Date(clock))).toEqual(same);
    expect(await texts(book, id)).toEqual(['b']);
  });

  it('many at a time', async () => {
    const book = await open('one', asked);
    const ids = Array.from({ length: 30 }, newId);
    for (let round = 0; round < 8; round += 1)
      await book.change(() => ids.map((id) => note(id, `words ${round}`)));
    await sync(book, server);
    clock += 10 * DAY;
    expect(await forgetPast(book, server, new Date(clock))).toEqual(same);
    const left = await readable(await onServer());
    expect(left).toContain('words 7');
    expect(left).not.toMatch(/words [0-6]/);
  });

  it.each([false, true])('and stays as quick to open (turned: %s)', async (turned) => {
    const book = await open('one', asked);
    const ids = Array.from({ length: 30 }, newId);
    for (let round = 0; round < 11; round += 1)
      await book.change(() => ids.map((id) => note(id, `${round}`)));
    await sync(book, server);
    clock += 10 * DAY;
    await forgetPast(book, server, new Date(clock));
    await open('one', asked);
    // Notes come in no order: the same holds the other way round.
    const stored = book.device.notes.bind(book.device);
    vi.spyOn(Device.prototype, 'notes').mockImplementation(async () => {
      const all = await stored();
      return turned ? all.reverse() : all;
    });
    const opens = vi.spyOn(crypto.subtle, 'decrypt');
    await open('one', asked);
    const count = opens.mock.calls.length;
    vi.restoreAllMocks();
    // 30 notes and 300 of what was before, of which a full note names 250.
    if (asked) expect(count).toBeLessThan(150);
    else expect(count).toBe(330);
  });

  it('only in a book that says so: in any other, what somebody emptied is told of', async () => {
    const book = await open('one', asked);
    const id = newId();
    for (const text of ['a', 'b']) await book.change(() => [note(id, text)]);
    await sync(book, server);
    clock += 10 * DAY;
    const keeps = await open('other', asked, false);
    await expect(forgetPast(keeps, server, new Date(clock))).rejects.toThrow(TypeError);
    expect(await texts(keeps, id)).toEqual(['b', 'a']);
    await forgetPast(book, server, new Date(clock));
    await sync(keeps, server);
    expect(keeps.unproven.size).toBe(1);
    expect(keeps.records.get(id)?.text).toBe('b');
  });

  it('and nobody can put other words in the place of what was before', async () => {
    const book = await open('one', asked);
    const id = newId();
    for (const text of ['a', 'b']) await book.change(() => [note(id, text)]);
    await sync(book, server);
    const all = await Promise.all(
      (await onServer()).map(async (each) => ({ ...each, ...(await openSigned(keys, each)) })),
    );
    const change = all.find(({ content }) => content.k === CHANGE);
    if (!change) throw new Error('none');
    const other = { ...change.content, note: 'x' } as Content;
    const place = { id: change.id, version: 2 };
    const { record } = await sealSigned(keys, place, other, signer);
    await server.send(keys.book, [{ id: newId(), records: [record] }]);
    await sync(book, server);
    expect([...book.unproven]).toEqual([change.id]);
    expect(await texts(book, id)).toEqual(['b']);
  });
});
