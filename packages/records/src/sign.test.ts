import { sql } from 'drizzle-orm';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookServer } from './api.js';
import { fromBase64url, toBase64url } from './bytes.js';
import type { Join } from './conflict.js';
import { Device } from './device.js';
import { newId } from './ids.js';
import { type BookKeys, bookKeys, newKeyring, readKeys } from './keyring.js';
import { type Change, DELETED, MOST_SIGNED, OpenBook, type Signing } from './open.js';
import { type Content, sealRecord, type StoredRecord } from './record.js';
import { booksRoutes } from './server/http.js';
import type { RecordsDatabase } from './server/store.js';
import {
  CHANGE,
  changeOf,
  isSignedBy,
  openSigned,
  type Place,
  sealSigned,
  type Signed,
  type Signer,
} from './sign.js';
import example from './signed-example.json' with { type: 'json' };
import { sync } from './sync.js';
import { testDatabase } from './test-support.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

const APP = 'tally';
const KEYRING = `bk1.${'n'.repeat(16)}.${'k'.repeat(80)}`;
const at = '2026-12-24T09:30:00.000Z';

async function person() {
  const { privateKey, publicKey } = (await crypto.subtle.generateKey('Ed25519', false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const written = toBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', publicKey)));
  const signer: Signer = { member: newId(), key: privateKey };
  return { signer, member: signer.member, written };
}
type Person = Awaited<ReturnType<typeof person>>;

let database: RecordsDatabase;
let close: () => void;
let book: string;
let keys: BookKeys;
let sama: Person;
let amara: Person;
beforeAll(async () => {
  ({ database, close } = await testDatabase({ onePerPerson: false }));
});
afterAll(() => close());
beforeEach(async () => {
  book = newId();
  keys = await bookKeys(APP, newKeyring(), book);
  [sama, amara] = [await person(), await person()];
});

describe('a signature', () => {
  const place: Place = { id: newId(), version: 2 };
  const dinner: Content = { k: 'expense', f: 1, at, amount: 9000, who: ['b', 'a'] };

  it('says who wrote it, and the content comes back without it', async () => {
    const { record } = await sealSigned(keys, place, dinner, sama.signer);
    const signed = await openSigned(keys, record);
    expect(signed.content).toEqual(dinner);
    expect(signed.proof?.by).toBe(sama.member);
    expect(await isSignedBy(keys, place, signed, [sama.written])).toBe(true);
    expect(await isSignedBy(keys, place, signed, ['nonsense', amara.written, sama.written])).toBe(
      true,
    );
  });

  it('is good for nothing else: another key, member, record, version, epoch, book, app or content', async () => {
    const { record } = await sealSigned(keys, place, dinner, sama.signer);
    const signed = await openSigned(keys, record);
    const { content, proof } = signed;
    if (!proof) throw new Error('none');
    const good = (
      where: Partial<Pick<BookKeys, 'app' | 'book'>>,
      to: Partial<Place>,
      what: Partial<Signed>,
      list = [sama.written],
    ) => isSignedBy({ ...keys, ...where }, { ...place, ...to }, { ...signed, ...what }, list);
    expect(await good({}, {}, {})).toBe(true);
    for (const wrong of [
      good({}, {}, {}, [amara.written]),
      good({}, {}, {}, []),
      good({}, {}, { proof: { ...proof, by: amara.member } }),
      good({}, { id: newId() }, {}),
      good({}, { version: 3 }, {}),
      good({}, {}, { proof: { ...proof, epoch: 2 } }),
      good({ book: newId() }, {}, {}),
      good({ app: 'ledger' }, {}, {}),
      good({}, {}, { content: { ...content, amount: 9001 } }),
      good({}, {}, { content: { ...content, who: ['a', 'b'] } }),
      good({}, {}, { content: { ...content, more: null } }),
      good({}, {}, { proof: undefined }),
    ])
      expect(await wrong).toBe(false);
  });

  it('does not depend on the order fields are written in, and has its own place in a record', async () => {
    const { record } = await sealSigned(keys, place, dinner, sama.signer);
    const { proof } = await openSigned(keys, record);
    const turned = { who: ['b', 'a'], amount: 9000, at, f: 1, k: 'expense' };
    expect(await isSignedBy(keys, place, { content: turned, proof }, [sama.written])).toBe(true);
    await expect(sealSigned(keys, place, { ...dinner, s: 1 }, sama.signer)).rejects.toThrow(
      'signature',
    );
  });

  it('of the kept example is still good', async () => {
    const old = await bookKeys(APP, readKeys(example.keyring), example.book);
    const record = { ...example.record, body: fromBase64url(example.record.body) };
    const signed = await openSigned(old, record);
    expect(signed.content).toEqual(example.content);
    expect(await isSignedBy(old, record, signed, [example.signedWith])).toBe(true);
  });
});

/** The server, asked by one account. Which member that is, it does not know. */
const serverFor = (account: string) =>
  bookServer(APP, (async (input, init) => {
    const routes = booksRoutes({ app: APP, onePerPerson: false, database: async () => database });
    const path = String(input);
    const handler = path.includes('/batches')
      ? routes.store
      : path.includes('/records')
        ? routes.read
        : init?.method === 'POST'
          ? routes.make
          : routes.list;
    return handler({
      person: { id: account },
      request: new Request(`https://app.example.com${path}`, {
        method: init?.method ?? 'GET',
        ...(init?.body ? { body: init.body } : {}),
      }),
    });
  }) as typeof fetch);

async function join(account: string) {
  const { members } = database.tables;
  await database.run(
    sql`INSERT INTO ${members} (book_id, person_id, keyring) VALUES (${book}, ${account}, ${KEYRING})`,
  );
}

let clock = Date.parse(at);
/** Whether the books here open what was before only when asked: everything has to hold both ways. */
let pastWhenAsked = false;
/** A device of a member, on which the book is signed. */
const keysInMember: Signing['keysOf'] = (member, now) => {
  const found = now(member);
  return found?.k === 'member' ? (found.keys as string[]) : [];
};
async function device(
  who: Person,
  account: string,
  wrong = 0,
  keysOf = keysInMember,
  joining?: Join,
) {
  globalThis.indexedDB = new IDBFactory();
  const store = await Device.open(`tally-book-${account}`);
  await store.keep({
    person: { id: account, name: account, email: `${account}@example.com` },
    appKey: keys.ids,
    book,
    keyring: KEYRING,
    seq: 0,
  });
  const opened = await OpenBook.open(store, keys, {
    now: () => (clock += 1000) + wrong,
    ...(joining ? { join: joining } : {}),
    signing: {
      signer: who.signer,
      keysOf,
      pastWhenAsked,
    },
  });
  const server = serverFor(account);
  return { opened, server, sync: () => sync(opened, server) };
}

const note = (id: string, text: string): Change => ({ id, content: { k: 'note', f: 1, text } });
const memberOf = ({ member, written }: Person): Change => ({
  id: member,
  content: { k: 'member', f: 1, keys: [written] },
});
const texts = (opened: OpenBook) =>
  [...opened.records.values()].filter(({ k }) => k === 'note').map(({ text }) => text);
const all = (opened: OpenBook) =>
  [...opened.records].sort(([a], [b]) => (a < b ? -1 : 1)).map((each) => JSON.stringify(each));
const same = { state: 'same' };

/** Sama and Amara in one book, on a device each. */
async function two() {
  await serverFor('sama').make({ id: book, keyring: KEYRING });
  await join('amara');
  const one = await device(sama, 'sama');
  await one.opened.change(() => [memberOf(sama), memberOf(amara)]);
  expect(await one.sync()).toEqual(same);
  const other = await device(amara, 'amara');
  expect(await other.sync()).toEqual(same);
  return { one, other };
}
/** Puts records on the server as somebody with the book's key and an app of their own could. */
const smuggle = async (...records: StoredRecord[]) => {
  const [result] = await serverFor('amara').send(book, [{ id: newId(), records }]);
  expect(result?.state).toBe('stored');
};

describe.each([
  ['opened whole', false],
  ['without what was before', true],
])('a book of several people, %s', (_, asked) => {
  beforeEach(() => {
    pastWhenAsked = asked;
  });

  it('shows who wrote what, on every device, and every step of how it came to that', async () => {
    const { one, other } = await two();
    const id = newId();
    await one.opened.change(() => [note(id, '90')]);
    expect(one.opened.writerOf(id)).toBe(sama.member);
    await one.sync();
    await other.sync();
    await other.opened.change(() => [note(id, '96')]);
    expect(other.opened.writerOf(id)).toBe(amara.member);
    await other.sync();
    await one.sync();
    await one.opened.change(() => [{ id, content: DELETED }]);
    // Not sent yet, and there all the same.
    for (const wait of [false, true]) {
      if (wait) {
        await one.sync();
        await other.sync();
      }
      for (const { opened } of wait ? [one, other] : [one]) {
        const { versions, whole } = await opened.history(id);
        expect(whole).toBe(true);
        expect(versions.map(({ version, by, content }) => [version, by, content.text])).toEqual([
          [3, sama.member, undefined],
          [2, amara.member, '96'],
          [1, sama.member, '90'],
        ]);
        expect(opened.records.has(id)).toBe(false);
        expect(opened.unproven.size).toBe(0);
      }
    }
  });

  it('counts nothing that is not signed by who it says', async () => {
    const { one } = await two();
    const id = newId();
    await one.opened.change(() => [note(id, 'mine')]);
    await one.sync();
    const next = { id, version: 2 };
    const fake = (
      await sealSigned(
        keys,
        next,
        { k: 'note', f: 1, at, text: 'forged' },
        {
          member: sama.member,
          key: amara.signer.key,
        },
      )
    ).record;
    const stranger = await person();
    const [a, b, c] = [newId(), newId(), newId()];
    const put = async (of: string, signer: Signer) =>
      (await sealSigned(keys, { id: of, version: 1 }, { k: 'note', f: 1, at, text: of }, signer))
        .record;
    const unsigned = await sealRecord(
      keys,
      { id: b, version: 1 },
      { k: 'note', f: 1, at, text: 'unsigned', s: { by: sama.member, sig: 'x' } },
    );
    await smuggle(fake, await put(a, stranger.signer), unsigned, await put(c, amara.signer));
    expect(await one.sync()).toEqual(same);
    expect(texts(one.opened)).toEqual([c]);
    expect([...one.opened.unproven].sort()).toEqual([id, a, b].sort());
    expect(one.opened.broken.size).toBe(0);
    expect(one.opened.writerOf(id)).toBeUndefined();
    expect(await one.opened.history(id)).toEqual({ versions: [], whole: false });

    // The stranger is let in: what they wrote counts from then on, without asking the server again.
    await one.opened.change(() => [memberOf(stranger)]);
    await one.sync();
    expect(texts(one.opened).sort()).toEqual([a, c].sort());
    // Writing over the forged one puts it right.
    await one.opened.change(() => [note(id, 'mine again')]);
    await one.sync();
    expect(one.opened.unproven).toEqual(new Set([b]));
    expect(texts(one.opened)).toContain('mine again');
  });

  it('counts a key that rests on a proven record, and nothing that only vouches for itself', async () => {
    // Sama's key counts by itself; anybody else's when a `yes` that is proven names it.
    const yesOf = new Map<string, string>();
    const vouched: Signing['keysOf'] = (member, now, proven) => {
      if (member === sama.member) return [sama.written];
      const id = yesOf.get(member) ?? '';
      const yes = now(id);
      return yes?.k === 'yes' && proven(id) ? [yes.key as string] : [];
    };
    const yesFor = (who: Person): Change => {
      const id = newId();
      yesOf.set(who.member, id);
      return { id, content: { k: 'yes', f: 1, key: who.written } };
    };
    const [nico, x, y] = [await person(), await person(), await person()];
    await serverFor('sama').make({ id: book, keyring: KEYRING });
    for (const account of ['amara', 'nico', 'x']) await join(account);
    const write = async (who: Person, account: string, changes: Change[]) => {
      const it = await device(who, account, 0, vouched);
      await it.opened.change(() => changes);
      expect(await it.sync()).toEqual(same);
    };
    // A chain: Sama says yes to Amara, Amara to Nico. Two strangers say yes to each other.
    await write(sama, 'sama', [yesFor(amara)]);
    await write(amara, 'amara', [yesFor(nico), note(newId(), 'amara')]);
    await write(nico, 'nico', [note(newId(), 'nico')]);
    await write(x, 'x', [yesFor(y), note(newId(), 'x')]);
    await write(y, 'x', [yesFor(x), note(newId(), 'y')]);

    const reader = await device(sama, 'sama', 0, vouched);
    expect(await reader.sync()).toEqual(same);
    expect(texts(reader.opened).sort()).toEqual(['amara', 'nico']);
    expect(reader.opened.unproven.size).toBe(4);
  });

  it('joins what two changed apart, with every step of how it came to that', async () => {
    const byField: Join = (from, theirs, mine) => ({
      content: {
        ...theirs,
        ...Object.fromEntries(
          Object.entries(mine).filter(([field, value]) => value !== from?.[field]),
        ),
      },
    });
    await serverFor('sama').make({ id: book, keyring: KEYRING });
    await join('amara');
    const one = await device(sama, 'sama', 0, keysInMember, byField);
    const id = newId();
    const write = (opened: OpenBook, fields: Record<string, string>) =>
      opened.change((now) => [
        { id, content: { k: 'note', f: 1, ...now.get(id), ...fields } as Change['content'] },
      ]);
    await one.opened.change(() => [memberOf(sama), memberOf(amara)]);
    await write(one.opened, { a: '1', b: '1' });
    await one.sync();
    const other = await device(amara, 'amara', 0, keysInMember, byField);
    await other.sync();

    await write(other.opened, { b: '2' });
    await write(other.opened, { b: '3' });
    await write(one.opened, { a: '2' });
    await one.sync();
    expect(await other.sync()).toEqual(same);
    await one.sync();
    expect(all(other.opened)).toEqual(all(one.opened));
    expect(one.opened.records.get(id)).toMatchObject({ a: '2', b: '3' });
    const { versions, whole } = await one.opened.history(id);
    expect(whole).toBe(true);
    expect(versions.map(({ by, content: { a, b } }) => [by, a, b])).toEqual([
      [amara.member, '2', '3'],
      [amara.member, '2', '2'],
      [sama.member, '2', '1'],
      [sama.member, '1', '1'],
    ]);
  });

  it('does not believe a lie about what was there before', async () => {
    const { one, other } = await two();
    const id = newId();
    await one.opened.change(() => [note(id, '90')]);
    await one.sync();
    await other.sync();
    const place = { id, version: 2 };
    const now = await sealSigned(keys, place, { k: 'note', f: 1, at, text: '96' }, amara.signer);
    // "It said 900 before, and Sama wrote that", with the signature of what Sama did write.
    const real = await sealSigned(
      keys,
      { id, version: 1 },
      { k: 'note', f: 1, at, text: '90' },
      sama.signer,
    );
    const lie = changeOf(id, 2, at, {
      content: { k: 'note', f: 1, at, text: '900' },
      proof: real.proof,
    }) as Content;
    const wrong = await sealSigned(keys, { id: newId(), version: 1 }, lie, amara.signer);
    await smuggle(now.record, wrong.record);
    await one.sync();
    expect(texts(one.opened)).toEqual(['96']);
    const { versions, whole } = await one.opened.history(id);
    expect(whole).toBe(false);
    expect(versions.map(({ content }) => content.text)).toEqual(['96']);
  });

  it('believes what was before only from whoever changed it, and lets nobody rewrite it', async () => {
    const { one, other } = await two();
    const id = newId();
    await other.opened.change(() => [note(id, 'one')]);
    await other.sync();
    await one.sync();
    await one.opened.change(() => [note(id, 'two')]);
    await one.sync();
    let change = '';
    for (const record of (await one.opened.device.read()).records)
      if ((await openSigned(keys, record)).content.k === CHANGE) change = record.id;
    expect(change).not.toBe('');
    expect(one.opened.records.has(change)).toBe(!asked);
    await expect(one.opened.change(() => [note(change, 'x')])).rejects.toThrow(TypeError);
    await expect(
      one.opened.change(() => [{ id: newId(), content: { k: CHANGE, f: 1 } }]),
    ).rejects.toThrow(TypeError);
    // Amara writes one more about Sama's change, and a second version of Sama's own.
    const signed = (place: Place, what: object) =>
      sealSigned(keys, place, what as Content, amara.signer).then(({ record }) => record);
    // She wrote the first version, so she can sign another one that never was.
    const never = { k: 'note', f: 1, at, text: 'zero' };
    const { proof } = await sealSigned(keys, { id, version: 1 }, never, amara.signer);
    await smuggle(
      await signed({ id: newId(), version: 1 }, changeOf(id, 2, at, { content: never, proof })),
      await signed({ id: change, version: 2 }, changeOf(id, 2, at, undefined)),
    );
    await one.sync();
    expect([...one.opened.unproven]).toEqual([change]);
    // What is left is Amara's word about Sama's change, which is not taken.
    const { versions, whole } = await one.opened.history(id);
    expect([versions.map(({ content }) => content.text), whole]).toEqual([['two'], false]);
  });

  it('keeps both when two changed one thing apart, and says rightly what was before', async () => {
    const { one, other } = await two();
    const id = newId();
    await one.opened.change(() => [note(id, 'first')]);
    await one.sync();
    await other.sync();
    await one.opened.change(() => [note(id, 'earlier')]);
    await other.opened.change(() => [note(id, 'later')]);
    await other.opened.change(() => [note(id, 'later still')]);
    for (const each of [one, other, one]) expect(await each.sync()).toEqual(same);
    expect(all(one.opened)).toEqual(all(other.opened));
    const { versions, whole } = await one.opened.history(id);
    expect(whole).toBe(true);
    expect(versions.map(({ by, content }) => [by, content.text])).toEqual([
      [amara.member, 'later still'],
      [amara.member, 'later'],
      [sama.member, 'earlier'],
      [sama.member, 'first'],
    ]);
    const kept = [...one.opened.records].filter(([, { k }]) => k === 'aside');
    expect(kept.map(([, { was }]) => (was as { text: string }).text)).toEqual(['earlier']);
  });

  it('still says rightly what was before when both had made the same change', async () => {
    const { one, other } = await two();
    const id = newId();
    await one.opened.change(() => [note(id, 'first')]);
    await one.sync();
    await other.sync();
    await one.opened.change(() => [note(id, 'same')]);
    await other.opened.change(() => [note(id, 'same')]);
    await other.opened.change(() => [note(id, 'and more')]);
    for (const each of [one, other, one]) expect(await each.sync()).toEqual(same);
    const { versions, whole } = await one.opened.history(id);
    expect(whole).toBe(true);
    // The one that stands is Sama's, so Amara's next change says so.
    expect(versions.map(({ by }) => by)).toEqual([amara.member, sama.member, sama.member]);
  });

  it('keeps every version that waits, since each is part of the history', async () => {
    const { one, other } = await two();
    const id = newId();
    for (const text of ['m', 'mi', 'mil']) await one.opened.change(() => [note(id, text)]);
    expect(one.opened.waiting).toBe(3);
    expect(await one.sync()).toEqual(same);
    expect(await other.sync()).toEqual(same);
    const { versions, whole } = await other.opened.history(id);
    expect(whole).toBe(true);
    expect(versions.map(({ version, content }) => [version, content.text])).toEqual([
      [3, 'mil'],
      [2, 'mi'],
      [1, 'm'],
    ]);
  });

  it('takes as much in one change as the server can store after settling', async () => {
    const { one } = await two();
    const some = (count: number) => Array.from({ length: count }, () => note(newId(), 'x'));
    await one.opened.change(() => some(MOST_SIGNED));
    await expect(one.opened.change(() => some(MOST_SIGNED + 1))).rejects.toThrow(RangeError);
    expect(await one.sync()).toEqual(same);
  });

  it('ends the same on five devices of four people, with every history whole', async () => {
    await serverFor('p0').make({ id: book, keyring: KEYRING });
    const people = await Promise.all(Array.from({ length: 4 }, person));
    for (const i of [1, 2, 3]) await join(`p${i}`);
    const devices: Awaited<ReturnType<typeof device>>[] = [];
    for (const i of [0, 1, 2, 3, 0])
      devices.push(await device(people[i] as Person, `p${i}`, i * 20_000 - 30_000));
    await devices[0]?.opened.change(() => people.map(memberOf));
    for (const each of devices) expect(await each.sync()).toEqual(same);
    let seed = 11;
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    const ids = Array.from({ length: 4 }, newId);
    for (let step = 0; step < 120; step += 1) {
      const each = devices[random(devices.length)];
      if (!each) throw new Error('none');
      if (random(3) === 0) expect(await each.sync()).toEqual(same);
      else
        await each.opened.change(() =>
          ids.filter(() => random(3) === 0).map((id) => note(id, `${random(8)}`)),
        );
    }
    for (let round = 0; round < 2; round += 1)
      for (const each of devices) expect(await each.sync()).toEqual(same);
    const [first, ...others] = devices.map(({ opened }) => all(opened));
    for (const each of others) expect(each).toEqual(first);
    let steps = 0;
    for (const { opened } of devices) {
      expect(opened.unproven.size + opened.broken.size).toBe(0);
      for (const id of ids) {
        const { versions, whole } = await opened.history(id);
        expect(whole).toBe(true);
        steps += versions.length;
      }
    }
    expect(steps).toBeGreaterThan(100);
  });
});
