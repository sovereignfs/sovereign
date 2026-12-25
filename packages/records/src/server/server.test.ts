import { afterEach, describe, expect, it, vi } from 'vitest';
import { toBase64url } from '../bytes.js';
import { newId } from '../ids.js';
import { bookKeys, newKeyring } from '../keyring.js';
import { sealRecord } from '../record.js';
import { testDatabase } from '../test-support.js';
import { booksRoutes } from './http.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

const KEYRING = `bk1.${'n'.repeat(16)}.${'k'.repeat(80)}`;
const closing: (() => void)[] = [];
afterEach(() => closing.splice(0).forEach((close) => close()));

async function server(app: string, onePerPerson: boolean) {
  const { database, close } = await testDatabase({ onePerPerson });
  closing.push(close);
  const routes = booksRoutes({ app, onePerPerson, database: async () => database });
  const ask = async (
    route: keyof typeof routes,
    person: string,
    path: string,
    body?: unknown,
    seen?: string,
  ): Promise<{ status: number; json: Record<string, unknown> }> => {
    const reply = await routes[route]({
      person: { id: person },
      request: new Request(`https://app.example.com/api/books${path}`, {
        ...(seen === undefined ? {} : { headers: { 'x-records-seen': seen } }),
        ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      }),
    });
    return { status: reply.status, json: (await reply.json()) as Record<string, unknown> };
  };
  return {
    ask,
    make: (person: string, id: string) => ask('make', person, '', { id, keyring: KEYRING }),
    books: async (person: string) =>
      ((await ask('list', person, '')).json.books as { id: string }[]).map(({ id }) => id).sort(),
  };
}

describe('making a book', () => {
  it('where a person has one gives the one they have, also to two devices at once', async () => {
    const { make, books } = await server('ledger', true);
    const [one, two] = [newId(), newId()];
    const made = await Promise.all([make('sama', one), make('sama', two)]);
    expect(made.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(made[0]?.json).toEqual(made[1]?.json);
    expect(await books('sama')).toHaveLength(1);
  });

  it('where a person has several makes each once, however often it is asked for', async () => {
    const { make, books } = await server('tally', false);
    const [one, two] = [newId(), newId()];
    expect((await make('sama', one)).status).toBe(201);
    expect((await make('sama', two)).status).toBe(201);
    const again = await make('sama', one);
    expect([again.status, again.json.book]).toMatchObject([200, { id: one }]);
    expect(await books('sama')).toEqual([one, two].sort());
  });

  it('is no way into a book of somebody else', async () => {
    for (const onePerPerson of [true, false]) {
      const { ask, make, books } = await server('tally', onePerPerson);
      const theirs = newId();
      await make('sama', theirs);
      expect((await make('nico', theirs)).status).toBe(409);
      expect(await books('nico')).toEqual([]);
      expect((await ask('read', 'nico', `/${theirs}/records?after=0`)).status).toBe(404);
    }
  });
});

it('a record of another app is refused', async () => {
  const { ask, make } = await server('tally', false);
  const book = newId();
  await make('sama', book);
  const send = async (app: string) => {
    const { body, ...rest } = await sealRecord(
      await bookKeys(app, newKeyring(), book),
      { id: newId(), version: 1 },
      { k: 'note', f: 1, at: '2026-12-24T09:30:00.000Z' },
    );
    const records = [{ ...rest, body: toBase64url(body) }];
    return ask('store', 'sama', `/${book}/batches`, { batches: [{ id: newId(), records }] });
  };
  expect((await send('ledger')).status).toBe(400);
  expect((await send('tally')).json).toMatchObject({ results: [{ state: 'stored', seq: 1 }] });
});

it('what a device has seen is looked for when it says so, and otherwise nothing is different', async () => {
  const { ask, make } = await server('tally', false);
  const book = newId();
  await make('sama', book);
  const keys = await bookKeys('tally', newKeyring(), book);
  const send = async (seen?: string) => {
    const { body, ...rest } = await sealRecord(
      keys,
      { id: newId(), version: 1 },
      { k: 'note', f: 1, at: '2026-12-24T09:30:00.000Z' },
    );
    const batches = [{ id: newId(), records: [{ ...rest, body: toBase64url(body) }] }];
    return ask('store', 'sama', `/${book}/batches`, { batches }, seen);
  };
  const read = (seen?: string) => ask('read', 'sama', `/${book}/records?after=0`, undefined, seen);
  expect((await read()).json).toMatchObject({ seq: 0, mark: null });
  const { results } = (await send()).json as { results: object[] };
  expect(results).toEqual([{ batch: expect.any(String), state: 'stored', seq: 1 }]);
  const { mark, ...first } = (await read()).json;
  expect(first).toMatchObject({ seq: 1, count: 1 });
  expect(first).not.toHaveProperty('seen');
  expect((await read(`1.${mark}`)).json).toMatchObject({ seen: 'known' });
  for (const other of [`1.${'x'.repeat(22)}`, `2.${mark}`]) {
    expect((await read(other)).json).toMatchObject({ seen: 'other' });
    expect((await send(other)).json).toMatchObject({ results: [{ state: 'unseen' }] });
  }
  for (const wrong of ['', '1', `0.${mark}`, `1.${mark}x`]) {
    expect((await read(wrong)).status).toBe(400);
    expect((await send(wrong)).status).toBe(400);
  }
  expect((await read()).json).toMatchObject({ seq: 1, count: 1 });
  expect((await send(`1.${mark}`)).json).toMatchObject({
    results: [{ state: 'stored', seq: 2, mark: expect.any(String) }],
  });
});
