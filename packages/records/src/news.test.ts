import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookServer } from './api.js';
import { newId } from './ids.js';
import { bookKeys, newKeyring } from './keyring.js';
import { listenForNews, type NewsSource } from './news.js';
import { sealRecord } from './record.js';
import { booksRoutes } from './server/http.js';
import { newsHub } from './server/news.js';
import type { RecordsDatabase } from './server/store.js';
import { testDatabase } from './test-support.js';

const APP = 'tally';
const KEYRING = `bk1.${'n'.repeat(16)}.${'k'.repeat(80)}`;

/** What was said on a stream so far. */
function heard(response: Response) {
  const said: string[] = [];
  const state = { said, ended: false };
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  void (async () => {
    for (;;) {
      const next = await reader?.read();
      if (!next || next.done) break;
      said.push(next.value);
    }
    state.ended = true;
  })();
  return state;
}
const NEW = 'data: new\n\n';
const news = ({ said }: ReturnType<typeof heard>) => said.filter((each) => each === NEW).length;

describe('the server', () => {
  let database: RecordsDatabase;
  let close: () => void;
  beforeAll(async () => {
    ({ database, close } = await testDatabase({ onePerPerson: false }));
  });
  afterAll(() => close());

  it('tells those who are in a book that something is new, and nothing of it', async () => {
    const hub = newsHub();
    const routes = booksRoutes({
      app: APP,
      onePerPerson: false,
      database: async () => database,
      news: hub,
    });
    const at = (person: string) =>
      bookServer(APP, async (path, init) => {
        const request = new Request(`https://tally.example.com${path as string}`, init);
        const handler = (path as string).endsWith('/batches') ? routes.store : routes.make;
        return handler({ request, person: { id: person } });
      });
    const keys = await bookKeys(APP, newKeyring(), newId());
    await at('sama').make({ id: keys.book, keyring: KEYRING });
    const listen = async (person: string) => {
      const request = new Request('https://tally.example.com/api/books/news');
      const response = await routes.news({ request, person: { id: person } });
      expect(response.headers.get('content-type')).toContain('text/event-stream');
      return heard(response);
    };
    const [one, other, devi] = [await listen('sama'), await listen('sama'), await listen('devi')];
    const place = { id: newId(), version: 1 };
    const content = { k: 'note', f: 1, at: '2027-01-01T09:00:00.000Z' };
    const batch = { id: newId(), records: [await sealRecord(keys, place, content)] };
    const send = (person: string) => at(person).send(keys.book, [batch]);
    await send('sama');
    await vi.waitFor(() => expect([news(one), news(other)]).toEqual([1, 1]));
    // Sent again, it is nothing new, and who is not in it neither tells nor is told.
    await send('sama');
    await expect(send('devi')).rejects.toThrow();
    hub.tell(['sama']);
    await vi.waitFor(() => expect(news(one)).toBe(2));
    expect(news(devi)).toBe(0);
    expect(new Set([...one.said, ...devi.said])).toEqual(new Set([':\n\n', NEW]));
    hub.close('sama');
    await vi.waitFor(() =>
      expect([one.ended, other.ended, devi.ended]).toEqual([true, true, false]),
    );
    hub.close('devi');
  });

  it('has no such address where the app has no hub, and stores all the same when telling fails', async () => {
    const context = {
      request: new Request('https://tally.example.com/api/books/news'),
      person: { id: 'sama' },
    };
    const deps = { app: APP, onePerPerson: false, database: async () => database };
    expect((await booksRoutes(deps).news(context)).status).toBe(404);

    const hub = {
      ...newsHub(),
      tell: () => {
        throw new Error('broken');
      },
    };
    const keys = await bookKeys(APP, newKeyring(), newId());
    const ask = (path: string, body: unknown) => ({
      request: new Request(`https://tally.example.com/api/books${path}`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
      person: { id: 'sama' },
    });
    const routes = booksRoutes({ ...deps, news: hub });
    await routes.make(ask('', { id: keys.book, keyring: KEYRING }));
    const server = bookServer(APP, async (path, init) =>
      routes.store(ask((path as string).replace('/api/books', ''), JSON.parse(String(init?.body)))),
    );
    const content = { k: 'note', f: 1, at: '2027-01-01T09:00:00.000Z' };
    const record = await sealRecord(keys, { id: newId(), version: 1 }, content);
    const [result] = await server.send(keys.book, [{ id: newId(), records: [record] }]);
    expect(result?.state).toBe('stored');
  });

  it('ends with the request, after a while, and the oldest of too many', async () => {
    const hub = newsHub({ most: 2, lifeMs: 60, pingMs: 15 });
    const gone = new AbortController();
    const first = heard(hub.open('sama', gone.signal));
    gone.abort();
    await vi.waitFor(() => expect(first.ended).toBe(true));
    const all = [1, 2, 3].map(() => heard(hub.open('sama')));
    await vi.waitFor(() => expect(all.map(({ ended }) => ended)).toEqual([true, false, false]));
    await vi.waitFor(() => expect(all[2]?.said.length).toBeGreaterThan(1));
    await vi.waitFor(() => expect(all.every(({ ended }) => ended)).toBe(true));
    hub.tell(['sama']);
    const aborted = heard(hub.open('sama', AbortSignal.abort()));
    await vi.waitFor(() => expect(aborted.ended).toBe(true));
  });

  it('stops writing to somebody who reads nothing', () => {
    const hub = newsHub();
    const { body } = hub.open('sama');
    for (let i = 0; i < 1000; i += 1) hub.tell(['sama']);
    // It was ended, so nobody is left to close, and the next one is told again.
    expect(body?.locked).toBe(false);
    const next = heard(hub.open('sama'));
    hub.tell(['sama']);
    return vi.waitFor(() => expect(news(next)).toBe(1));
  });
});

describe('the device', () => {
  let made: (NewsSource & { closed: boolean })[];
  let page: EventTarget & { visibilityState: DocumentVisibilityState };
  const event = new Event('x');
  beforeEach(() => {
    vi.useFakeTimers();
    made = [];
    page = Object.assign(new EventTarget(), { visibilityState: 'visible' as const });
  });
  afterEach(() => vi.useRealTimers());
  const listen = (onNews: () => void) =>
    listenForNews(onNews, {
      page,
      random: () => 1,
      connect: () => {
        const source = {
          onopen: null,
          onmessage: null,
          onerror: null,
          closed: false,
          close() {
            this.closed = true;
          },
        };
        made.push(source);
        return source;
      },
    });

  it('looks when it is told and each time it is connected, and comes back later and later', () => {
    const onNews = vi.fn();
    const end = listen(onNews);
    made[0]?.onopen?.(event);
    made[0]?.onmessage?.(event as MessageEvent);
    expect(onNews).toHaveBeenCalledTimes(2);
    made[0]?.onerror?.(event);
    expect(made[0]?.closed).toBe(true);
    vi.advanceTimersByTime(999);
    expect(made).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(made).toHaveLength(2);
    made[1]?.onerror?.(event);
    vi.advanceTimersByTime(1_999);
    expect(made).toHaveLength(2);
    vi.advanceTimersByTime(1);
    made[2]?.onopen?.(event);
    expect(onNews).toHaveBeenCalledTimes(3);
    made[2]?.onerror?.(event);
    vi.advanceTimersByTime(1_000);
    expect(made).toHaveLength(4);
    end();
    expect(made[3]?.closed).toBe(true);
  });

  it('rests while the page is hidden, and ends for good', () => {
    const end = listen(() => undefined);
    const show = (state: DocumentVisibilityState) => {
      page.visibilityState = state;
      page.dispatchEvent(new Event('visibilitychange'));
    };
    show('hidden');
    expect(made[0]?.closed).toBe(true);
    vi.advanceTimersByTime(600_000);
    expect(made).toHaveLength(1);
    show('visible');
    show('visible');
    expect(made).toHaveLength(2);
    made[1]?.onerror?.(event);
    end();
    vi.advanceTimersByTime(600_000);
    show('visible');
    expect(made).toHaveLength(2);
  });
});
