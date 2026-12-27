import { sql } from 'drizzle-orm';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookServer } from './api.js';
import type { Check } from './conflict.js';
import { Device } from './device.js';
import { newId } from './ids.js';
import { type BookKeys, bookKeys, newKeyring } from './keyring.js';
import { type Change, DELETED, MakesNoSense, OpenBook } from './open.js';
import { sealRecord } from './record.js';
import { booksRoutes } from './server/http.js';
import type { RecordsDatabase } from './server/store.js';
import { sync } from './sync.js';
import { testDatabase } from './test-support.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

/** Devices of one person against the server's own code and a real database. Only the network and the browser's store are made up. */
const ORIGIN = 'https://app.example.com';
const KEYRING = `bk1.${'n'.repeat(16)}.${'k'.repeat(80)}`;
const APP = 'tally';
let database: RecordsDatabase;
let close: () => void;
let book: string;
let keys: BookKeys;

const tables = () => database.tables;
const empty = async () => {
  const { books, members, records, batches } = tables();
  for (const table of [books, members, records, batches])
    await database.run(sql`DELETE FROM ${table}`);
};
beforeAll(async () => {
  ({ database, close } = await testDatabase({ onePerPerson: false }));
});
afterAll(() => close());
beforeEach(async () => {
  await empty();
  book = newId();
  keys = await bookKeys(APP, newKeyring(), book);
  await bookServer(APP, network().ask).make({ id: book, keyring: KEYRING });
});

type Weather = 'fine' | 'none' | 'answer lost' | 'signed out';
/** The way to the server, and what is wrong with it today. */
function network() {
  const way = {
    weather: 'fine' as Weather,
    change: (value: Record<string, unknown>) => value,
    ask: (async (input, init) => {
      if (way.weather === 'none') throw new TypeError('no network');
      const { list, make, store, read } = booksRoutes({
        app: APP,
        onePerPerson: false,
        database: async () => database,
      });
      const path = String(input);
      const handler = path.includes('/batches')
        ? store
        : path.includes('/records')
          ? read
          : init?.method === 'POST'
            ? make
            : list;
      if (way.weather === 'signed out')
        return Response.json({ error: 'not_signed_in' }, { status: 401 });
      const reply = await handler({
        request: new Request(ORIGIN + path, {
          method: init?.method ?? 'GET',
          ...(init?.headers ? { headers: init.headers } : {}),
          ...(init?.body ? { body: init.body } : {}),
        }),
        person: { id: 'sama' },
      });
      if (way.weather === 'answer lost') throw new TypeError('the connection broke');
      return Response.json(way.change((await reply.json()) as Record<string, unknown>), {
        status: reply.status,
      });
    }) as typeof fetch,
  };
  return way;
}

/** A device: a store of its own, which stays when the app is closed. */
async function device(now: () => number = Date.now) {
  const disk = new IDBFactory();
  const way = network();
  const store = async () => {
    globalThis.indexedDB = disk;
    return Device.open(`${APP}-book-sama`);
  };
  const first = await store();
  await first.keep({
    person: { id: 'sama', name: 'Sama', email: 'sama@example.com' },
    appKey: keys.ids,
    book,
    keyring: KEYRING,
    seq: 0,
  });
  return {
    way,
    /** Opens the app, or another tab of it. */
    open: async (told?: OpenBook['tell'], check?: Check) =>
      OpenBook.open(await store(), keys, {
        now,
        ...(told ? { told } : {}),
        ...(check ? { check } : {}),
      }),
    sync: (opened: OpenBook) => sync(opened, bookServer(APP, way.ask)),
  };
}

const note = (id: string, text: string): Change => ({ id, content: { k: 'note', f: 1, text } });
const write = (opened: OpenBook, id: string, text: string) => opened.change(() => [note(id, text)]);
const texts = (opened: OpenBook) =>
  [...opened.records.values()]
    .filter(({ k }) => k === 'note')
    .map(({ text }) => text)
    .sort();
const asides = (opened: OpenBook) => [...opened.records.values()].filter(({ k }) => k === 'aside');
const shown = (opened: OpenBook) =>
  JSON.stringify([...opened.records].sort(([a], [b]) => (a < b ? -1 : 1)));

describe('one device', () => {
  it('shows a change at once, keeps it without a network and through a restart, and sends it later', async () => {
    const phone = await device();
    phone.way.weather = 'none';
    const opened = await phone.open();
    let told = 0;
    opened.subscribe(() => (told += 1));
    const id = newId();
    await write(opened, id, 'coffee');
    expect(texts(opened)).toEqual(['coffee']);
    expect(told).toBeGreaterThan(0);
    expect(await phone.sync(opened)).toEqual({ state: 'unreachable' });
    await write(opened, id, 'two coffees');

    const again = await phone.open();
    expect(texts(again)).toEqual(['two coffees']);
    expect(again.waiting).toBe(2);
    phone.way.weather = 'signed out';
    expect(await phone.sync(again)).toEqual({ state: 'signed-out' });
    phone.way.weather = 'fine';
    expect(await phone.sync(again)).toEqual({ state: 'same' });
    expect(again.waiting).toBe(0);

    const laptop = await (await device()).open();
    expect(await phone.sync(laptop)).toEqual({ state: 'same' });
    expect(texts(laptop)).toEqual(['two coffees']);
  });

  it('is not confused by a batch that was stored and whose answer was lost', async () => {
    const phone = await device();
    const opened = await phone.open();
    await write(opened, newId(), 'coffee');
    phone.way.weather = 'answer lost';
    expect(await phone.sync(opened)).toEqual({ state: 'unreachable' });
    expect(opened.waiting).toBe(1);
    phone.way.weather = 'fine';
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect(texts(opened)).toEqual(['coffee']);
    expect(asides(opened)).toEqual([]);
  });

  it('sends more than one request holds, and reads more than one page', async () => {
    const phone = await device();
    const opened = await phone.open();
    for (let i = 0; i < 130; i += 1)
      await opened.change(() => Array.from({ length: 6 }, () => note(newId(), `${i}`)));
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    const other = await device();
    const read = await other.open();
    expect(await other.sync(read)).toEqual({ state: 'same' });
    expect(read.records.size).toBe(780);
    expect(shown(read)).toBe(shown(opened));
  });

  it('keeps a deleted record out of sight, on every device', async () => {
    const [phone, laptop] = [await device(), await device()];
    const [a, b] = [await phone.open(), await laptop.open()];
    const id = newId();
    await write(a, id, 'coffee');
    await phone.sync(a);
    await laptop.sync(b);
    expect(texts(b)).toEqual(['coffee']);
    await b.change(() => [{ id, content: DELETED }]);
    await laptop.sync(b);
    await phone.sync(a);
    expect(a.records.size + b.records.size).toBe(0);
  });
});

describe('two tabs', () => {
  it('show the same, and neither writes over the other', async () => {
    const phone = await device();
    const first = await phone.open((ids) => void second.refresh(ids));
    const second: OpenBook = await phone.open((ids) => void first.refresh(ids));
    const id = newId();
    const add = (opened: OpenBook) =>
      opened.change((records) => [note(id, `${records.get(id)?.text ?? ''}x`)]);
    await Promise.all([add(first), add(second), add(first), add(second)]);
    await first.refresh();
    await second.refresh();
    expect(texts(first)).toEqual(['xxxx']);
    expect(texts(second)).toEqual(['xxxx']);
    expect(await phone.sync(second)).toEqual({ state: 'same' });
    await first.refresh();
    expect(first.waiting).toBe(0);
  });
});

describe('the queue', () => {
  it('is not swapped for another once a tab has added to it', async () => {
    const opened = await (await device()).open();
    await write(opened, newId(), 'one');
    const read = opened.queued().map(({ n }) => n);
    await write(opened, newId(), 'two');
    expect(await opened.device.requeue(read, [], [])).toBe(false);
    expect((await opened.device.read([])).waiting).toHaveLength(2);
  });
});

describe('changes that wait to be sent', () => {
  const stored = async (id: string) => {
    const { records } = tables();
    const [row] = await database.all<{ version: number }>(
      sql`SELECT version FROM ${records} WHERE record_id = ${id}`,
    );
    return row?.version;
  };
  const batchesStored = async () => {
    const { batches } = tables();
    return (await database.all(sql`SELECT batch_id FROM ${batches}`)).length;
  };
  const type = async (opened: OpenBook, id: string, ...some: string[]) => {
    for (const text of some) await write(opened, id, text);
  };
  const queueOf = async (opened: OpenBook) =>
    (await opened.device.read([])).waiting.map(({ records }) =>
      records.map(({ id, version }) => ({ id, version })),
    );

  it('are one batch and one version if they are to one record, also over a restart', async () => {
    const phone = await device();
    let opened = await phone.open();
    const id = newId();
    await type(opened, id, 'm', 'mi', 'mil');
    const [first] = opened.queued();
    opened.device.close();
    opened = await phone.open();
    await type(opened, id, 'milk');
    expect(opened.waiting).toBe(1);
    expect(opened.queued()[0]?.id).not.toBe(first?.id);
    expect(texts(opened)).toEqual(['milk']);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect([await stored(id), await batchesStored()]).toEqual([1, 1]);

    // The same for a record the server has: one more than it holds.
    await type(opened, id, 'milk a', 'milk and', 'milk and tea');
    expect(await queueOf(opened)).toEqual([[{ id, version: 2 }]]);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect([await stored(id), await batchesStored()]).toEqual([2, 2]);
    const laptop = await device();
    const read = await laptop.open();
    await laptop.sync(read);
    expect(shown(read)).toBe(shown(opened));
  });

  it('are later than what they replace, whatever the clock says', async () => {
    let clock = Date.parse('2026-12-24T09:00:00.000Z');
    const phone = await device(() => (clock -= 1000));
    const opened = await phone.open();
    const id = newId();
    await type(opened, id, 'one');
    const before = String(opened.records.get(id)?.at);
    await type(opened, id, 'two');
    expect(opened.waiting).toBe(1);
    expect(String(opened.records.get(id)?.at) > before).toBe(true);
  });

  it('are joined to nothing whose answer was lost, so nobody is in conflict with themselves', async () => {
    const phone = await device();
    let opened = await phone.open();
    const id = newId();
    await type(opened, id, 'm', 'mi');
    phone.way.weather = 'answer lost';
    expect(await phone.sync(opened)).toEqual({ state: 'unreachable' });
    const [sent] = (await opened.device.read([])).waiting;
    // The app is closed and opened, and the person goes on.
    opened.device.close();
    opened = await phone.open();
    await type(opened, id, 'mil', 'milk');
    const { waiting } = await opened.device.read([]);
    expect(waiting).toHaveLength(2);
    expect(waiting[0]).toEqual(sent);
    phone.way.weather = 'fine';
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect(texts(opened)).toEqual(['milk']);
    expect(asides(opened)).toEqual([]);
    expect([await stored(id), await batchesStored()]).toEqual([2, 2]);
  });

  it('are not joined to what another tab is sending at that moment', async () => {
    const phone = await device();
    const [first, second] = [await phone.open(), await phone.open()];
    const id = newId();
    await type(first, id, 'mi');
    await second.refresh();
    const { ask } = phone.way;
    let typed = 0;
    phone.way.ask = (async (input, init) => {
      if (String(input).includes('/batches') && typed === 0) {
        typed += 1;
        // The request is on its way. The other tab was told nothing.
        await type(second, id, 'mil', 'milk');
      }
      return ask(input, init);
    }) as typeof fetch;
    expect(await phone.sync(first)).toEqual({ state: 'same' });
    await second.refresh();
    for (const each of [first, second]) {
      expect(texts(each)).toEqual(['milk']);
      expect(asides(each)).toEqual([]);
    }
    expect([await stored(id), await batchesStored()]).toEqual([2, 2]);
  });

  it('leave a batch from before 0.7.0 as it is, since nobody knows whether it was sent', async () => {
    const phone = await device();
    const id = newId();
    const { device: disk } = await phone.open();
    const content = { k: 'note', f: 1, at: '2026-12-24T09:00:00.000Z', text: 'mi' };
    const old = { id: newId(), records: [await sealRecord(keys, { id, version: 1 }, content)] };
    expect(await disk.append(old)).toBe(true);
    const opened = await phone.open();
    await type(opened, id, 'mil', 'milk');
    const { waiting } = await disk.read([]);
    expect(waiting).toHaveLength(2);
    expect(waiting[0]).toMatchObject(old);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect([texts(opened), asides(opened), await stored(id)]).toEqual([['milk'], [], 2]);
  });

  it('are seen in another tab, which never writes over them', async () => {
    const phone = await device();
    const [first, second] = [await phone.open(), await phone.open()];
    const [id, other] = [newId(), newId()];
    const more = (opened: OpenBook, ...also: Change[]) =>
      opened.change((records) => [note(id, `${records.get(id)?.text ?? ''}x`), ...also]);
    await more(first);
    await second.refresh();
    await more(first);
    // The same version, and another text.
    await second.refresh([id]);
    expect(texts(second)).toEqual(['xx']);
    await more(first);
    // Not told of the third. It would be joined, but to a batch that is gone.
    await more(second);
    expect(texts(second)).toEqual(['xxxx']);
    expect(second.waiting).toBe(1);
    // Nor of the fourth and fifth, and with another record beside it, so that it is a batch of its own.
    await first.refresh();
    await more(first);
    await more(second, note(other, 'other'));
    expect(texts(second)).toEqual(['other', 'xxxxxx']);
    // Nor of what was joined and sent meanwhile: the version is the one it knows, and the text is not.
    await first.refresh();
    await more(first);
    await second.refresh();
    await more(first);
    expect(await phone.sync(first)).toEqual({ state: 'same' });
    await more(second);
    expect(texts(second)).toEqual(['other', 'xxxxxxxxx']);
    expect(await phone.sync(second)).toEqual({ state: 'same' });
    await first.refresh();
    expect(shown(first)).toBe(shown(second));
    expect(asides(first)).toEqual([]);
  });

  it('keep their order when others came in between, and only the newest is joined', async () => {
    const phone = await device();
    const opened = await phone.open();
    const [a, b] = [newId(), newId()];
    await type(opened, a, 'a1', 'a2');
    await type(opened, b, 'b1', 'b2');
    await type(opened, a, 'a3', 'a4');
    await opened.change(() => [note(a, 'a5'), note(b, 'b3')]);
    await opened.change(() => [note(b, 'b4'), note(a, 'a6')]);
    await type(opened, b, 'b5');
    const [one, two, three, four, ...rest] = await queueOf(opened);
    expect([one, two, three]).toEqual([
      [{ id: a, version: 1 }],
      [{ id: b, version: 1 }],
      [{ id: a, version: 2 }],
    ]);
    expect(new Map(four?.map(({ id, version }) => [id, version]))).toEqual(
      new Map([
        [a, 3],
        [b, 2],
      ]),
    );
    expect(rest).toEqual([[{ id: b, version: 3 }]]);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect(texts(opened)).toEqual(['a6', 'b5']);
    expect([await stored(a), await stored(b)]).toEqual([3, 3]);
  });

  it('are checked as the one step they become, and stay two if that makes no sense', async () => {
    const steps: string[] = [];
    // One letter more at a time, and nothing may be deleted that is not there.
    const check: Check = (now, changes) =>
      changes.every(({ id, version, content }) => {
        const before = String(now(id)?.text ?? '');
        steps.push(`${version}: ${before} > ${String(content.text)}`);
        return content.k === 'deleted'
          ? now(id) !== undefined
          : String(content.text).length <= before.length + 1;
      });
    const phone = await device();
    const opened = await phone.open(undefined, check);
    const id = newId();
    await type(opened, id, 'a', 'b');
    // On what is there, and then on what was there before, as the first version it still is.
    expect(steps).toEqual(['1:  > a', '2: a > b', '1:  > b']);
    expect(opened.waiting).toBe(1);
    await type(opened, id, 'bc');
    expect(opened.waiting).toBe(2);
    await expect(type(opened, id, 'bcdef')).rejects.toThrow(MakesNoSense);
    await opened.change(() => [{ id, content: DELETED }]);
    expect(await queueOf(opened)).toEqual([[{ id, version: 1 }], [{ id, version: 2 }]]);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect([opened.unsaved, opened.records.size, await stored(id)]).toEqual([0, 0, 2]);
  });

  it('are one deleted record if a new one was deleted before it was sent', async () => {
    const [phone, laptop] = [await device(), await device()];
    const [opened, read] = [await phone.open(), await laptop.open()];
    const id = newId();
    await type(opened, id, 'nothing');
    await opened.change(() => [{ id, content: DELETED }]);
    expect(await queueOf(opened)).toEqual([[{ id, version: 1 }]]);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect(await laptop.sync(read)).toEqual({ state: 'same' });
    expect([opened.records.size, read.records.size, await stored(id)]).toEqual([0, 0, 1]);
    await type(read, id, 'back');
    await laptop.sync(read);
    await phone.sync(opened);
    expect(texts(opened)).toEqual(['back']);
  });

  it('are in conflict with another device as one, and both texts are kept', async () => {
    let clock = Date.parse('2026-12-24T09:00:00.000Z');
    const now = () => (clock += 1000);
    const [phone, laptop] = [await device(now), await device(now)];
    const [a, b] = [await phone.open(), await laptop.open()];
    const id = newId();
    await type(a, id, 'first');
    await phone.sync(a);
    await laptop.sync(b);
    await type(a, id, 'their', 'theirs');
    await type(b, id, 'm', 'mi', 'mine');
    await phone.sync(a);
    expect(await laptop.sync(b)).toEqual({ state: 'same' });
    await phone.sync(a);
    for (const each of [a, b]) {
      expect(texts(each)).toEqual(['mine']);
      expect(asides(each)).toMatchObject([{ of: id, was: { text: 'theirs' } }]);
    }
    expect(shown(a)).toBe(shown(b));
  });

  it('are joined after the queue was put right only to what is as it was', async () => {
    const opened = await (await device()).open();
    const [a, b] = [newId(), newId()];
    await type(opened, a, 'a');
    await type(opened, b, 'b');
    const { waiting } = await opened.device.read([]);
    const [one, two] = waiting;
    if (!one || !two) throw new Error('none');
    const numbers = async () => (await opened.device.read([])).waiting.map(({ n }) => n);
    // The second stays, and the first is another one now.
    const anew = { id: newId(), records: one.records };
    expect(await opened.device.requeue(await numbers(), [anew, two], [])).toBe(true);
    await opened.refresh();
    await type(opened, b, 'bb');
    expect(opened.waiting).toBe(2);
    const again = {
      id: newId(),
      records: (await opened.device.read([])).waiting[1]?.records ?? [],
    };
    expect(await opened.device.requeue(await numbers(), [anew, again], [])).toBe(true);
    await opened.refresh();
    await type(opened, b, 'bbb');
    expect(opened.waiting).toBe(3);
  });
});

describe('a change while the queue is being sent', () => {
  /** Runs `then` once the store says a batch is the server's, and before the open book has looked at that. */
  const onceSettled = (opened: OpenBook, then: () => Promise<void>) => {
    const settle = opened.device.settle.bind(opened.device);
    opened.device.settle = async (n) => {
      opened.device.settle = settle;
      await settle(n);
      await then();
    };
  };

  it('never takes what was just sent off the screen, nor shows what it was before', async () => {
    const phone = await device();
    const opened = await phone.open();
    const [changed, added] = [newId(), newId()];
    await write(opened, changed, 'first');
    await phone.sync(opened);
    await opened.change(() => [note(changed, 'second'), note(added, 'new')]);

    const seen = new Set<string>();
    opened.subscribe(() => {
      const text = (id: string) => String(opened.records.get(id)?.text);
      seen.add(`${text(changed)}, ${text(added)}`);
    });
    const settledFirst: unknown[] = [];
    onceSettled(opened, async () => {
      await write(opened, newId(), 'meanwhile');
      settledFirst.push(texts(opened));
    });
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect(settledFirst).toEqual([['meanwhile', 'new', 'second']]);
    expect([...seen]).toEqual(['second, new']);
  });

  it(
    'is kept when the others are versions ahead of what is waiting here',
    { timeout: 5000 },
    async () => {
      const [phone, laptop] = [await device(), await device()];
      const [ahead, opened] = [await phone.open(), await laptop.open()];
      const id = newId();
      await write(ahead, id, 'first');
      await phone.sync(ahead);
      await laptop.sync(opened);
      await write(opened, id, 'waiting');
      for (const text of ['second', 'third', 'fourth']) await write(ahead, id, text);
      await phone.sync(ahead);

      // The person writes once theirs is in the store, and before the queue was put right.
      const merge = opened.device.merge.bind(opened.device);
      let writing: Promise<void> | undefined;
      opened.device.merge = async (...given) => {
        const wrong = await merge(...given);
        writing ??= write(opened, id, 'meanwhile');
        return wrong;
      };
      expect(await laptop.sync(opened)).toEqual({ state: 'same' });
      await writing;
      expect(await laptop.sync(opened)).toEqual({ state: 'same' });
      await phone.sync(ahead);
      expect(texts(opened)).toEqual(['meanwhile']);
      expect(shown(ahead)).toBe(shown(opened));
    },
  );

  it('nor in another tab, which has not been told yet', async () => {
    const phone = await device();
    const [first, second] = [await phone.open(), await phone.open()];
    await write(first, newId(), 'sent');
    await second.refresh();
    expect(await phone.sync(first)).toEqual({ state: 'same' });
    await write(second, newId(), 'meanwhile');
    expect(texts(second)).toEqual(['meanwhile', 'sent']);
    expect(second.waiting).toBe(1);
  });
});

describe('two devices that changed the same', () => {
  const both = async (check?: Check) => {
    let clock = Date.parse('2026-12-24T09:00:00.000Z');
    const now = () => (clock += 1000);
    const [phone, laptop] = [await device(now), await device(now)];
    const [a, b] = [await phone.open(undefined, check), await laptop.open(undefined, check)];
    const id = newId();
    await write(a, id, 'first');
    await phone.sync(a);
    await laptop.sync(b);
    return { phone, laptop, a, b, id };
  };

  it('keep the later one, and the other beside it, whoever is first to send', async () => {
    for (const early of [true, false]) {
      await empty();
      await bookServer(APP, network().ask).make({ id: book, keyring: KEYRING });
      const { phone, laptop, a, b, id } = await both();
      await write(a, id, 'earlier');
      await write(b, id, 'later');
      for (const each of early ? [phone, laptop, phone] : [laptop, phone, laptop])
        expect(await each.sync(each === phone ? a : b)).toEqual({ state: 'same' });
      expect(texts(a)).toEqual(['later']);
      expect(asides(a)).toMatchObject([{ of: id, was: { text: 'earlier' } }]);
      expect(shown(a)).toBe(shown(b));
    }
  });

  it('say nothing when both did the same', async () => {
    const { phone, laptop, a, b, id } = await both();
    await write(a, id, 'same');
    await write(b, id, 'same');
    await phone.sync(a);
    await laptop.sync(b);
    await phone.sync(a);
    expect(asides(a)).toEqual([]);
    expect(texts(a)).toEqual(['same']);
    expect(shown(a)).toBe(shown(b));
  });

  it('do not send what makes no sense any more, whole, and keep it to be shown', async () => {
    const check: Check = (now, changes) =>
      !changes.some(({ id: of, content }) => content.k === 'note' && now(of)?.k === 'deleted');
    const { phone, laptop, a, b, id } = await both(check);
    await a.change(() => [{ id, content: DELETED }]);
    await phone.sync(a);
    const other = newId();
    await b.change(() => [note(id, 'later'), note(other, 'belongs to it')]);
    await write(b, newId(), 'has nothing to do with it');
    expect(await laptop.sync(b)).toEqual({ state: 'same' });
    expect(texts(b)).toEqual(['has nothing to do with it']);
    expect(b.unsaved).toBe(1);
    const [kept] = await b.device.unsaved();
    expect(kept?.records.map((record) => record.id)).toEqual([id, other]);
    const [lost] = await b.notSaved();
    expect(lost?.records.map(({ content }) => content.text)).toEqual(['later', 'belongs to it']);
    // Seen, and gone from the device once somebody said so.
    await b.forgetNotSaved(lost?.n ?? -1);
    expect([b.unsaved, await b.notSaved()]).toEqual([0, []]);
    await phone.sync(a);
    expect(shown(a)).toBe(shown(b));
  });

  it('agree in the end whatever happens, and lose nothing unseen', async () => {
    let seed = 7;
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    const devices = [];
    for (const wrong of [0, -90_000, 40_000]) {
      // Clocks that are wrong, one by a minute and a half.
      const made = await device(() => Date.now() + wrong);
      devices.push({ made, opened: await made.open() });
    }
    const ids = Array.from({ length: 5 }, newId);
    const before = new Map<string, string[]>();
    for (let step = 0; step < 300; step += 1) {
      const each = devices[random(devices.length)];
      if (!each) throw new Error('none');
      const what = random(10);
      if (what < 5) {
        const some = ids.filter(() => random(3) === 0);
        await each.opened.change((records) =>
          some.map((id, i) => {
            const text = `${step}.${i}`;
            before.set(text, [String(records.get(id)?.text ?? '')]);
            return note(id, text);
          }),
        );
      } else if (what < 9) {
        each.made.way.weather =
          (['fine', 'fine', 'fine', 'none', 'answer lost'] as const)[random(5)] ?? 'fine';
        // The person goes on writing while it sends.
        const busy = random(2) === 0 ? ids[random(ids.length)] : undefined;
        await Promise.all([
          each.made.sync(each.opened),
          busy &&
            each.opened.change((records) => {
              before.set(`${step}`, [String(records.get(busy)?.text ?? '')]);
              return [note(busy, `${step}`)];
            }),
        ]);
      } else {
        each.opened.device.close();
        each.opened = await each.made.open();
      }
    }
    for (let round = 0; round < 2; round += 1)
      for (const { made, opened } of devices) {
        made.way.weather = 'fine';
        expect(await made.sync(opened)).toEqual({ state: 'same' });
      }
    const [one, two, three] = devices.map(({ opened }) => shown(opened));
    expect(two).toBe(one);
    expect(three).toBe(one);
    // Everything ever written still stands, is kept beside, or was replaced by somebody who had seen it.
    const [{ opened } = { opened: undefined }] = devices;
    if (!opened) throw new Error('none');
    const kept = [
      ...texts(opened),
      ...asides(opened).map(({ was }) => (was as { text: string }).text),
    ].map(String);
    const seen = new Set<string>();
    for (let text = kept.pop(); text !== undefined; text = kept.pop()) {
      if (seen.has(text)) continue;
      seen.add(text);
      kept.push(...(before.get(text) ?? []));
    }
    expect(before.size).toBeGreaterThan(100);
    expect(asides(opened).length).toBeGreaterThan(10);
    expect([...before.keys()].filter((text) => !seen.has(text))).toEqual([]);
  });
});

describe('a server that is wrong', () => {
  const settled = async () => {
    const phone = await device();
    const opened = await phone.open();
    const id = newId();
    for (const text of ['one', 'two']) {
      await write(opened, id, text);
      await write(opened, newId(), 'other');
      await phone.sync(opened);
    }
    return { phone, opened, id };
  };

  it('is noticed when it went back, and nothing here is lost', async () => {
    const { phone, opened } = await settled();
    const { books } = tables();
    await database.run(sql`UPDATE ${books} SET seq = 1`);
    await write(opened, newId(), 'new');
    phone.way.change = (value) =>
      'results' in value ? { results: [{ batch: 'x', state: 'stored' }] } : value;
    expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'wrong' });
    phone.way.change = (value) => value;
    expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'behind' });
    expect(texts(opened)).toEqual(['new', 'other', 'other', 'two']);
  });

  it('is noticed when a record is gone, or is an older one', async () => {
    const { phone, opened, id } = await settled();
    phone.way.change = (value) => ('count' in value ? { ...value, count: 2 } : value);
    expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'differs' });
    phone.way.change = (value) => value;
    const { records } = tables();
    await database.run(sql`DELETE FROM ${records} WHERE record_id = ${id}`);
    await write(opened, id, 'three');
    expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'behind' });
    expect(opened.waiting).toBe(1);
  });

  it('cannot put an older version in the place of a newer one', async () => {
    const { phone, opened, id } = await settled();
    const [now] = (await opened.device.read([id])).records;
    const old = await sealRecord(
      keys,
      { id, version: 1 },
      { k: 'note', f: 1, at: '2026-12-24T09:00:00.000Z', text: 'one' },
    );
    const { books, records } = tables();
    await database.run(sql`UPDATE ${books} SET seq = seq + 1`);
    await database.run(
      sql`UPDATE ${records} SET version = 1, seq = (SELECT seq FROM ${books}), body = ${Buffer.from(old.body)} WHERE record_id = ${id}`,
    );
    expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'behind' });
    expect((await opened.device.read([id])).records).toEqual([now]);
    expect(texts(opened)).toContain('two');
  });

  it('does no harm with a record that does not open: it is counted as broken and not shown', async () => {
    const { phone, opened, id } = await settled();
    const { records } = tables();
    const bad = crypto.getRandomValues(new Uint8Array(16));
    const other = await device();
    const read = await other.open();
    const row = (await opened.device.read([id])).records[0];
    if (!row) throw new Error('none');
    const body = new Uint8Array(row.body);
    body.set(bad, body.length - 16);
    await database.run(
      sql`UPDATE ${records} SET body = ${Buffer.from(body)} WHERE record_id = ${id}`,
    );
    expect(await other.sync(read)).toEqual({ state: 'same' });
    expect([...read.broken]).toEqual([id]);
    expect(read.records.has(id)).toBe(false);
    expect(await phone.sync(opened)).toEqual({ state: 'same' });
    expect(texts(opened)).toContain('two');
  });

  it('is not believed when what it says is not an answer', async () => {
    const { phone, opened } = await settled();
    for (const nonsense of [
      { records: 'all', next: 1, more: false, seq: 4, count: 3 },
      { records: [], next: 0, more: true, seq: 9, count: 3 },
      {
        records: [{ id: newId(), version: 1, epoch: 1, body: 'AAAA' }],
        next: 5,
        more: false,
        seq: 5,
        count: 4,
      },
    ]) {
      phone.way.change = () => nonsense;
      expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'wrong' });
    }
    phone.way.change = (value) => value;
    await empty();
    expect(await phone.sync(opened)).toEqual({ state: 'trouble', why: 'gone' });
    expect(opened.records.size).toBe(3);
  });
});

describe('a server that was put back from a backup', () => {
  /** Everything the server has, as a backup keeps it. Returns what puts it back. */
  const backup = async () => {
    const saved = await Promise.all(
      Object.values(tables()).map(async (table) => ({
        table,
        rows: await database.all<Record<string, unknown>>(sql`SELECT * FROM ${table}`),
      })),
    );
    return async () => {
      for (const { table, rows } of saved) {
        await database.run(sql`DELETE FROM ${table}`);
        for (const row of rows) {
          const names = sql.raw(Object.keys(row).join(', '));
          const values = Object.values(row).map(
            (value) => sql`${value instanceof Uint8Array ? Buffer.from(value) : value}`,
          );
          await database.run(
            sql`INSERT INTO ${table} (${names}) VALUES (${sql.join(values, sql`, `)})`,
          );
        }
      }
    };
  };
  const BEHIND = { state: 'trouble', why: 'behind' };
  const SAME = { state: 'same' };

  /** A phone and a laptop with the same book, and a backup of that moment. */
  const both = async () => {
    const [phone, laptop] = [await device(), await device()];
    const [a, b] = [await phone.open(), await laptop.open()];
    const id = newId();
    await write(a, id, 'before');
    await phone.sync(a);
    await laptop.sync(b);
    return { phone, laptop, a, b, id, putBack: await backup() };
  };

  it('is noticed though another device has written as much since', async () => {
    const { phone, laptop, a, b, putBack } = await both();
    await write(a, newId(), 'lost by the server');
    expect(await phone.sync(a)).toEqual(SAME);
    await putBack();
    await write(b, newId(), 'written after');
    expect(await laptop.sync(b)).toEqual(SAME);
    // The same number of batches and of records, and not the same book.
    expect(await phone.sync(a)).toEqual(BEHIND);
    expect(texts(a)).toEqual(['before', 'lost by the server']);
  });

  it('is noticed by a device that wrote as much itself, and is sent nothing', async () => {
    const { phone, a, id, putBack } = await both();
    await write(a, id, 'lost by the server');
    await phone.sync(a);
    await putBack();
    await write(a, newId(), 'written after');
    expect(await phone.sync(a)).toEqual(BEHIND);
    expect(a.waiting).toBe(1);
    expect(texts(a)).toEqual(['lost by the server', 'written after']);
    const other = await device();
    const read = await other.open();
    await other.sync(read);
    expect(texts(read)).toEqual(['before']);
  });

  it('is noticed later too, when others have gone further, and when nothing new was made', async () => {
    const { phone, laptop, a, b, id, putBack } = await both();
    await write(a, id, 'lost by the server');
    await phone.sync(a);
    await putBack();
    for (const text of ['two', 'three', 'four']) {
      await write(b, id, text);
      expect(await laptop.sync(b)).toEqual(SAME);
    }
    expect(await phone.sync(a)).toEqual(BEHIND);
    expect(texts(a)).toEqual(['lost by the server']);
    // And again each time, not only once.
    expect(await phone.sync(await phone.open())).toEqual(BEHIND);
  });

  it('is noticed when the last batch this device saw was sent once more, on top of something else', async () => {
    const { phone, laptop, a, b, putBack } = await both();
    await write(a, newId(), 'lost by the server');
    await phone.sync(a);
    await write(b, newId(), 'sent twice');
    laptop.way.weather = 'answer lost';
    await laptop.sync(b);
    await phone.sync(a);
    expect(texts(a)).toContain('sent twice');
    await putBack();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const tablet = await device();
    const c = await tablet.open();
    await write(c, newId(), 'written after');
    expect(await tablet.sync(c)).toEqual(SAME);
    laptop.way.weather = 'fine';
    expect(await laptop.sync(b)).toEqual(SAME);
    // The same number, the same batch, and another book before it.
    expect(await phone.sync(a)).toEqual(BEHIND);
  });

  it('is no trouble when no device had anything newer', async () => {
    const { phone, laptop, a, b, putBack } = await both();
    await putBack();
    await write(a, newId(), 'after');
    expect(await phone.sync(a)).toEqual(SAME);
    expect(await laptop.sync(b)).toEqual(SAME);
    expect(shown(a)).toBe(shown(b));
  });

  /** Counts how often everything is asked for from the start. */
  const fromTheStart = (each: Awaited<ReturnType<typeof device>>) => {
    const { ask } = each.way;
    const all = { times: 0 };
    each.way.ask = (input, init) => {
      if (/after=0(&|$)/.test(String(input))) all.times += 1;
      return ask(input, init);
    };
    return all;
  };

  describe('and a device that cannot say what it saw', () => {
    /** As a device is that was last synced by a version from before marks. */
    const fromBefore = async (opened: OpenBook) => {
      const kept = await opened.device.kept();
      if (!kept) throw new Error('none');
      const { seen, ...rest } = kept;
      expect(seen).toBeDefined();
      await opened.device.keep(rest);
    };

    it('reads everything once, sends what waits, and is sure from then on', async () => {
      const { phone, laptop, a, b, id } = await both();
      await fromBefore(a);
      await write(a, id, 'waiting');
      await write(b, newId(), 'meanwhile');
      await laptop.sync(b);
      const all = fromTheStart(phone);
      expect(await phone.sync(a)).toEqual(SAME);
      expect(all.times).toBe(1);
      expect(texts(a)).toEqual(['meanwhile', 'waiting']);
      expect(await phone.sync(a)).toEqual(SAME);
      expect(all.times).toBe(1);
      await laptop.sync(b);
      expect(shown(a)).toBe(shown(b));
    });

    it('finds what a server had lost before', async () => {
      const { phone, laptop, a, b, putBack } = await both();
      await write(a, newId(), 'lost by the server');
      await phone.sync(a);
      await fromBefore(a);
      await putBack();
      await write(b, newId(), 'written after');
      await laptop.sync(b);
      for (let i = 0; i < 2; i += 1)
        expect(await phone.sync(a)).toEqual({ state: 'trouble', why: 'differs' });
      expect(texts(a)).toContain('lost by the server');
      // Not taken for the server it knew, or it would be the same again as soon as the numbers are.
      expect((await a.device.kept())?.seen).toBeUndefined();
    });
  });

  it('is told from one that only forgot old batches, by reading everything', async () => {
    const { phone, laptop, a, b, id, putBack } = await both();
    const { batches } = tables();
    // As the server does ninety days later, when something new is stored.
    const forget = () =>
      database.run(sql`DELETE FROM ${batches} WHERE seq < (SELECT MAX(seq) FROM ${batches})`);
    await write(b, newId(), 'months later');
    await laptop.sync(b);
    await forget();
    const all = fromTheStart(phone);
    await write(a, id, 'waiting');
    expect(await phone.sync(a)).toEqual(SAME);
    expect(all.times).toBe(1);
    expect(texts(a)).toEqual(['months later', 'waiting']);

    await putBack();
    const tablet = await device();
    const c = await tablet.open();
    for (const text of ['two', 'three', 'four', 'five']) await write(c, newId(), text);
    expect(await tablet.sync(c)).toEqual(SAME);
    await forget();
    expect((await phone.sync(a)).state).toBe('trouble');
  });

  it('is not suspected when it is an older one that has no marks, and nobody waits for them', async () => {
    const { phone, a } = await both();
    const { ask } = phone.way;
    phone.way.ask = ((input, init) => ask(input, { ...init, headers: {} })) as typeof fetch;
    phone.way.change = (value) => {
      const { mark, ...rest } = value;
      if ('records' in value) expect(mark).toBeDefined();
      if (Array.isArray(value.results)) expect(value.results[0]).not.toHaveProperty('mark');
      return rest;
    };
    await write(a, newId(), 'sent');
    expect(await phone.sync(a)).toEqual(SAME);
    phone.way.ask = ask;
    phone.way.change = (value) => value;
    await write(a, newId(), 'and again');
    expect(await phone.sync(a)).toEqual(SAME);
  });

  it('is not suspected when something on the way drops the question', async () => {
    const { phone, a } = await both();
    const { ask } = phone.way;
    phone.way.ask = ((input, init) => ask(input, { ...init, headers: {} })) as typeof fetch;
    const all = fromTheStart(phone);
    await write(a, newId(), 'sent');
    expect(await phone.sync(a)).toEqual(SAME);
    expect(await phone.sync(a)).toEqual(SAME);
    expect(all.times).toBe(0);
  });

  it('forgets nothing when the answer to a batch is all a device heard', async () => {
    const { phone, a, id, putBack } = await both();
    await write(a, id, 'lost by the server');
    const { ask } = phone.way;
    // The app ends between the answer and reading.
    phone.way.ask = ((input, init) => {
      if (String(input).includes('/records')) throw new TypeError('ended');
      return ask(input, init);
    }) as typeof fetch;
    expect(await phone.sync(a)).toEqual({ state: 'unreachable' });
    expect(a.waiting).toBe(0);
    phone.way.ask = ask;
    await putBack();
    await write(a, newId(), 'new');
    expect(await phone.sync(a)).toEqual(BEHIND);
  });

  it('is not suspected by another book that takes the place of the one here', async () => {
    const { a } = await both();
    const kept = await a.device.kept();
    if (!kept) throw new Error('none');
    expect(kept.seen).toBeDefined();
    await a.device.replace({ ...kept, book: newId(), seq: 0 }, []);
    expect((await a.device.kept())?.seen).toBeUndefined();
  });

  it('is not believed when it says what it cannot', async () => {
    const { phone, a } = await both();
    for (const lie of [{ mark: 'short' }, { mark: 7 }, { seen: 'perhaps' }, { seen: 7 }]) {
      phone.way.change = (value) => ({ ...value, ...lie });
      expect(await phone.sync(a)).toEqual({ state: 'trouble', why: 'wrong' });
    }
  });
});
