import { sql } from 'drizzle-orm';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookServer } from './api.js';
import { Device } from './device.js';
import { newId } from './ids.js';
import { bookKeys, type Keyring, newKeyring, unwrapKeyring, wrapKeyring } from './keyring.js';
import { type Change, OpenBook } from './open.js';
import {
  giverOf,
  handKeyring,
  makePersonKeys,
  nextEpoch,
  openHanded,
  type PersonKeys,
} from './person.js';
import { sealRecord } from './record.js';
import { booksRoutes } from './server/http.js';
import {
  closeEpoch,
  raiseEpoch,
  type RecordsDatabase,
  setOwnKeyring,
  storeBatch,
} from './server/store.js';
import { WRAPPED_KEYRING } from './shape.js';
import { type Rekey, sync } from './sync.js';
import { testDatabase } from './test-support.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

/**
 * **A new epoch when somebody goes,** against the server's own code and a real database. Three people share a book; Nico goes; what is written after can be
 * read by Sama and Amara and not by Nico, whose keys the server no longer takes.
 */
const ORIGIN = 'https://app.example.com';
const APP = 'tally';
let database: RecordsDatabase;
let close: () => void;
let book: string;

beforeAll(async () => {
  ({ database, close } = await testDatabase({ onePerPerson: false, epochs: true }));
});
afterAll(() => close());

interface Person {
  readonly name: string;
  readonly appKey: CryptoKey;
  readonly keys: PersonKeys;
}
const people = new Map<string, Person>();
const person = async (name: string): Promise<Person> => {
  const appKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  const { keys } = await makePersonKeys(appKey, { app: APP, person: name });
  const made = { name, appKey, keys };
  people.set(name, made);
  return made;
};
/** Who is in the book now. In an app the server says so, and the app checks it against the book. */
let members: string[] = [];

const routes = () => booksRoutes({ app: APP, onePerPerson: false, database: async () => database });
const askAs = (name: string) =>
  (async (input, init) => {
    const path = String(input);
    const all = routes();
    const handler = path.includes('/batches')
      ? all.store
      : path.includes('/records')
        ? all.read
        : path.includes('/epochs')
          ? all.raise
          : path.includes('/keyring')
            ? all.keyring
            : init?.method === 'POST'
              ? all.make
              : all.list;
    const reply = await handler({
      request: new Request(ORIGIN + path, {
        method: init?.method ?? 'GET',
        ...(init?.body ? { body: init.body } : {}),
      }),
      person: { id: name },
    });
    return Response.json(await reply.json(), { status: reply.status });
  }) as typeof fetch;

/** A person's keyring as the server has it for them, opened: locked by them, or handed to them by somebody whose signing key is known. */
async function openKeyring(me: Person, text: string): Promise<Keyring> {
  if (WRAPPED_KEYRING.test(text))
    return unwrapKeyring(me.appKey, text, { app: APP, person: me.name, book });
  const giver = people.get(giverOf(text) ?? '');
  const opened = await openHanded({
    app: APP,
    book,
    handed: text,
    me: { person: me.name, keys: me.keys },
    giverKeys: giver ? [giver.keys.public.sign] : [],
  });
  return opened.keyring;
}

const keyringFor = (from: Person, to: string, keyring: Keyring) => {
  const them = people.get(to) as Person;
  return to === from.name
    ? wrapKeyring(from.appKey, keyring, { app: APP, person: to, book })
    : handKeyring({
        app: APP,
        book,
        keyring,
        from: { person: from.name, sign: from.keys.sign },
        to: { person: to, receive: them.keys.public.receive },
      });
};

/** What an app does when the server takes nothing more under the keys it has: fetch its keyring, make the next epoch if nobody has, lock what was handed. */
const rekeyFor =
  (me: Person): Rekey =>
  async () => {
    const server = bookServer(APP, askAs(me.name));
    for (let tries = 0; tries < 3; tries += 1) {
      const mine = (await server.books()).find(({ id }) => id === book);
      if (!mine?.epochs) return undefined;
      let keyring = await openKeyring(me, mine.keyring);
      const newest = Math.max(...keyring.keys());
      if (newest < mine.epochs.newest) return undefined;
      if (mine.epochs.closed >= newest) {
        const next = nextEpoch(keyring);
        const keyrings = await Promise.all(
          members.map(async (to) => ({ person: to, keyring: await keyringFor(me, to, next) })),
        );
        const raised = await server.raise(book, newest + 1, keyrings);
        if (raised.state !== 'raised') continue;
        keyring = next;
      } else if (!WRAPPED_KEYRING.test(mine.keyring)) {
        const own = await wrapKeyring(me.appKey, keyring, { app: APP, person: me.name, book });
        if ((await server.setKeyring(book, own, newest)) === 'stale') continue;
      }
      return bookKeys(APP, keyring, book);
    }
    return undefined;
  };

const note = (id: string, text: string): Change => ({ id, content: { k: 'note', f: 1, text } });
const texts = (opened: OpenBook) =>
  [...opened.records.values()]
    .filter(({ k }) => k === 'note')
    .map(({ text }) => text)
    .sort();

/** A device of one person, with the keys it has now. */
async function device(me: Person) {
  globalThis.indexedDB = new IDBFactory();
  const store = await Device.open(`${APP}-book-${me.name}`);
  const own = (await bookServer(APP, askAs(me.name)).books()).find(({ id }) => id === book);
  const keys = await bookKeys(APP, await openKeyring(me, own?.keyring ?? ''), book);
  const opened = await OpenBook.open(store, keys, {
    signing: {
      signer: { member: me.name, key: me.keys.sign },
      keysOf: (member) => {
        const them = people.get(member);
        return them ? [them.keys.public.sign] : [];
      },
    },
  });
  return {
    opened,
    write: (text: string) => opened.change(() => [note(newId(), text)]),
    sync: (rekey = true) =>
      sync(opened, bookServer(APP, askAs(me.name)), rekey ? { rekey: rekeyFor(me) } : {}),
  };
}

let sama: Person;
let amara: Person;
let nico: Person;
beforeEach(async () => {
  for (const table of ['books', 'members', 'records', 'batches', 'epochs'])
    await database.run(sql.raw(`DELETE FROM ${table}`));
  [sama, amara, nico] = await Promise.all([person('sama'), person('amara'), person('nico')]);
  book = newId();
  const first = newKeyring();
  await bookServer(APP, askAs('sama')).make({
    id: book,
    keyring: await keyringFor(sama, 'sama', first),
  });
  // How people are let in is the app's. Here Sama hands the keyring to both, and the server is told they are in.
  for (const to of ['amara', 'nico'])
    await database.run(
      sql`INSERT INTO members (book_id, person_id, keyring) VALUES (${book}, ${to}, ${await keyringFor(sama, to, first)})`,
    );
  members = ['sama', 'amara', 'nico'];
});

/** Nico goes: the app takes him out and closes the epoch, in one transaction. */
const nicoGoes = () =>
  database.transaction(async (tx) => {
    await tx.run(sql`DELETE FROM members WHERE book_id = ${book} AND person_id = 'nico'`);
    await closeEpoch(tx, book);
    members = ['sama', 'amara'];
  });

describe('the server', () => {
  const sealed = async (epoch: number) => {
    const keyring = new Map(newKeyring());
    for (let e = 2; e <= epoch; e += 1) keyring.set(e, crypto.getRandomValues(new Uint8Array(32)));
    const record = await sealRecord(
      await bookKeys(APP, keyring, book),
      { id: newId(), version: 1 },
      {
        k: 'note',
        f: 1,
        at: '2026-12-24T09:30:00.000Z',
      },
    );
    return { id: newId(), records: [record] };
  };

  it('takes every epoch up to the newest until somebody goes, and none after it until the next is made', async () => {
    expect(await storeBatch(database, 'sama', book, await sealed(1))).toMatchObject({
      state: 'stored',
    });
    expect(await storeBatch(database, 'sama', book, await sealed(2))).toEqual({
      state: 'stale',
      epochs: { newest: 1, closed: 0 },
    });
    const before = await sealed(1);
    expect(await storeBatch(database, 'amara', book, before)).toMatchObject({ state: 'stored' });
    await nicoGoes();
    expect(await storeBatch(database, 'sama', book, await sealed(1))).toEqual({
      state: 'stale',
      epochs: { newest: 1, closed: 1 },
    });
    // Stored before he went, and sent again because the answer was lost: it is told so, and not refused.
    expect(await storeBatch(database, 'amara', book, before)).toMatchObject({ state: 'already' });
    expect(await storeBatch(database, 'nico', book, await sealed(1))).toBeUndefined();
  });

  it('makes the next epoch once, for exactly the people in the book, and only after somebody went', async () => {
    const ring = `bk1.${'n'.repeat(16)}.${'k'.repeat(80)}`;
    const both = [
      { person: 'sama', keyring: ring },
      { person: 'amara', keyring: ring },
    ];
    expect(await raiseEpoch(database, 'sama', book, 2, both)).toMatchObject({
      state: 'not_closed',
    });
    await nicoGoes();
    expect(await raiseEpoch(database, 'nico', book, 2, both)).toBeUndefined();
    expect(await raiseEpoch(database, 'sama', book, 2, both.slice(0, 1))).toEqual({
      state: 'members',
    });
    expect(
      await raiseEpoch(database, 'sama', book, 2, [...both, { person: 'nico', keyring: ring }]),
    ).toEqual({
      state: 'members',
    });
    expect(await raiseEpoch(database, 'sama', book, 3, both)).toMatchObject({
      state: 'not_closed',
    });
    const [one, two] = await Promise.all([
      raiseEpoch(database, 'sama', book, 2, both),
      raiseEpoch(database, 'amara', book, 2, both),
    ]);
    expect([one?.state, two?.state].sort()).toEqual(['already', 'raised']);
    expect(await storeBatch(database, 'sama', book, await sealed(1))).toMatchObject({
      state: 'stale',
    });
    expect(await storeBatch(database, 'sama', book, await sealed(2))).toMatchObject({
      state: 'stored',
    });
  });

  it('lets a person put only their own keyring in place, and only one with the newest epoch', async () => {
    const ring = `bk1.${'m'.repeat(16)}.${'k'.repeat(80)}`;
    expect(await setOwnKeyring(database, 'amara', book, ring, 2)).toBe('stale');
    expect(await setOwnKeyring(database, 'amara', book, ring, 1)).toBe('done');
    const rows = await database.all<{ person: string; keyring: string }>(
      sql`SELECT person_id AS person, keyring FROM members WHERE book_id = ${book} ORDER BY person_id`,
    );
    expect(rows.filter(({ keyring }) => keyring === ring).map(({ person: p }) => p)).toEqual([
      'amara',
    ]);
    expect(await setOwnKeyring(database, 'somebody', book, ring, 1)).toBeUndefined();
  });

  it('changes nothing for an app that keeps no epochs', async () => {
    const { database: plain, close: done } = await testDatabase({ onePerPerson: true });
    try {
      await expect(closeEpoch(plain, book)).rejects.toThrow(TypeError);
      const routes2 = booksRoutes({ app: APP, onePerPerson: true, database: async () => plain });
      const reply = await routes2.list({
        request: new Request(`${ORIGIN}/api/books`),
        person: { id: 'sama' },
      });
      expect(await reply.json()).toEqual({ books: [] });
    } finally {
      done();
    }
  });
});

describe('devices, when somebody goes', () => {
  it('end with a new epoch that the two who stay read, and Nico does not', async () => {
    const [samas, amaras, nicos] = await Promise.all([device(sama), device(amara), device(nico)]);
    await samas.write('before, from Sama');
    expect(await samas.sync()).toEqual({ state: 'same' });

    await nicoGoes();
    await amaras.write('after, from Amara');
    await samas.write('after, from Sama');
    // Amara's device is the first to meet the closed epoch, and makes the next one.
    expect(await amaras.sync()).toEqual({ state: 'same' });
    expect(amaras.opened.keys.epoch).toBe(2);
    // Sama's finds it made, opens what Amara handed her, and locks it as her own.
    expect(await samas.sync()).toEqual({ state: 'same' });
    expect(samas.opened.keys.epoch).toBe(2);
    expect(await amaras.sync()).toEqual({ state: 'same' });

    const all = ['after, from Amara', 'after, from Sama', 'before, from Sama'];
    expect(texts(samas.opened)).toEqual(all);
    expect(texts(amaras.opened)).toEqual(all);
    expect([samas.opened.broken.size, amaras.opened.broken.size]).toEqual([0, 0]);
    const own = (await bookServer(APP, askAs('sama')).books())[0];
    expect(own?.keyring).toMatch(WRAPPED_KEYRING);

    // Nico is told the book is not his, and what was written after he went does not open with what he had.
    expect(await nicos.sync()).toEqual({ state: 'trouble', why: 'gone' });
    const records = await database.all<{
      epoch: number;
      id: string;
      version: number;
      body: Uint8Array;
    }>(
      sql`SELECT record_id AS id, version, epoch, body FROM records WHERE book_id = ${book} AND epoch = 2`,
    );
    expect(records.length).toBeGreaterThan(0);
    const { openRecord } = await import('./record.js');
    for (const record of records)
      await expect(
        openRecord(nicos.opened.keys, { ...record, body: new Uint8Array(record.body) }),
      ).rejects.toThrow();
  });

  it('take the newer keys also on a device that had nothing to send', async () => {
    const [samas, amaras] = await Promise.all([device(sama), device(amara)]);
    await nicoGoes();
    await samas.write('after, from Sama');
    expect(await samas.sync()).toEqual({ state: 'same' });
    expect(amaras.opened.waiting).toBe(0);
    expect(await amaras.sync()).toEqual({ state: 'same' });
    expect(amaras.opened.keys.epoch).toBe(2);
    expect(texts(amaras.opened)).toEqual(['after, from Sama']);
    expect(amaras.opened.broken.size).toBe(0);
  });

  it('wait, and lose nothing, when the app has no newer keys to give', async () => {
    const amaras = await device(amara);
    await nicoGoes();
    await amaras.write('after, from Amara');
    expect(await amaras.sync(false)).toEqual({ state: 'stale', epochs: { newest: 1, closed: 1 } });
    expect(amaras.opened.waiting).toBe(1);
    expect(await amaras.sync()).toEqual({ state: 'same' });
    expect(amaras.opened.waiting).toBe(0);
  });

  it('agree when two make the next epoch at the same moment', async () => {
    const [samas, amaras] = await Promise.all([device(sama), device(amara)]);
    await nicoGoes();
    await samas.write('from Sama');
    await amaras.write('from Amara');
    const both = await Promise.all([samas.sync(), amaras.sync()]);
    expect(both).toEqual([{ state: 'same' }, { state: 'same' }]);
    expect(await samas.sync()).toEqual({ state: 'same' });
    expect(texts(samas.opened)).toEqual(['from Amara', 'from Sama']);
    expect(texts(amaras.opened)).toEqual(['from Amara', 'from Sama']);
    expect([samas.opened.keys.epoch, amaras.opened.keys.epoch]).toEqual([2, 2]);
  });
});

it('a keyring that is not the book’s is not taken as newer keys', async () => {
  const amaras = await device(amara);
  const other = await bookKeys(APP, nextEpoch(newKeyring()), newId());
  expect(await amaras.opened.useKeys(other)).toBe(false);
  const fewer = await bookKeys(APP, newKeyring(), book);
  expect(await amaras.opened.useKeys(fewer)).toBe(false);
});
