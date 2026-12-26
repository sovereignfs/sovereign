import { describe, expect, it } from 'vitest';
import { type Change, type Held, type Join, type QueuedBatch, settleQueue } from './conflict.js';
import type { Content } from './record.js';

const at = (minute: number) => `2026-12-24T09:${String(minute).padStart(2, '0')}:00.000Z`;
const note = (minute: number, fields: Record<string, string>): Content => ({
  k: 'note',
  f: 1,
  at: at(minute),
  ...fields,
});
/** Field by field, and nothing to say where both changed the same one. */
const byField: Join = (from, theirs, mine) => {
  if (theirs.k !== mine.k) return undefined;
  const joined: Record<string, Content[string]> = { ...theirs };
  for (const [field, value] of Object.entries(mine)) {
    if (field === 'at' || value === from?.[field]) continue;
    if (theirs[field] !== from?.[field] && theirs[field] !== value) return undefined;
    joined[field] = value as string;
  }
  return { content: joined as Content };
};
const settle = (
  server: Record<string, Held>,
  queue: QueuedBatch[],
  join: Join | undefined = byField,
  check = (_now: (id: string) => Content | undefined, _changes: readonly Change[]) => true,
) => {
  let n = 0;
  return settleQueue(
    (id) => server[id],
    queue,
    check,
    () => `new ${(n += 1)}`,
    join,
  );
};
const first = note(1, { a: 'first', b: 'first' });

describe('two changes that an app joins', () => {
  const theirs = note(2, { a: 'theirs', b: 'first' });
  const mine = note(3, { a: 'first', b: 'mine' });
  const queue = [{ id: 'one', records: [{ id: 'x', version: 2, content: mine, from: first }] }];

  it('both stand, on top of the others’ version, at the later moment', () => {
    for (const moment of [2, 5]) {
      const { changed, queue: out } = settle(
        { x: { version: 2, content: { ...theirs, at: at(moment) } } },
        queue,
      );
      expect(changed).toBe(true);
      expect(out).toEqual([
        {
          id: undefined,
          records: [
            {
              id: 'x',
              version: 3,
              content: note(Math.max(moment, 3), { a: 'theirs', b: 'mine' }),
            },
          ],
        },
      ]);
    }
  });

  it('follow the old rule without a join, and where it has no answer or nothing is known of the start', () => {
    const server = { x: { version: 2, content: theirs } };
    const [batch] = queue;
    const unknown = [
      { id: 'one', records: (batch?.records ?? []).map(({ from: _from, ...each }) => each) },
    ];
    for (const outcome of [
      settleQueue(
        (id) => server[id as 'x'],
        queue,
        () => true,
        () => 'new 1',
      ),
      settle(server, queue, () => undefined),
      settle(server, unknown),
    ])
      expect(outcome.queue[0]?.records.map(({ content }) => content)).toEqual([
        mine,
        { k: 'aside', f: 1, at: at(3), of: 'x', was: theirs },
      ]);
  });

  it('send nothing when the others’ version stands, and keep beside it what the app says', () => {
    const server = { x: { version: 2, content: theirs } };
    expect(settle(server, queue, (_from, theirs) => ({ content: theirs })).queue).toEqual([]);
    const kept = settle(server, queue, (_from, theirs, mine) => ({ content: theirs, aside: mine }));
    expect(kept.queue).toEqual([
      {
        id: undefined,
        records: [
          {
            id: 'new 1',
            version: 1,
            content: { k: 'aside', f: 1, at: at(3), of: 'x', was: mine },
          },
        ],
      },
    ]);
  });

  it('are asked with nothing before when both made the record', () => {
    const asked: unknown[] = [];
    settle(
      { x: { version: 1, content: theirs } },
      [{ id: 'one', records: [{ id: 'x', version: 1, content: mine }] }],
      (from, ...others) => {
        asked.push([from, ...others]);
        return undefined;
      },
    );
    expect(asked).toEqual([[undefined, theirs, mine, 'x']]);
  });

  it('go on through the queue: a second change does not take back what came from the others', () => {
    const again = note(4, { a: 'first', b: 'mine again' });
    const { queue: out } = settle({ x: { version: 2, content: theirs } }, [
      ...queue,
      { id: 'two', records: [{ id: 'x', version: 3, content: again, from: mine }] },
    ]);
    expect(out.map(({ records }) => records)).toEqual([
      [{ id: 'x', version: 3, content: note(3, { a: 'theirs', b: 'mine' }) }],
      [{ id: 'x', version: 4, content: note(4, { a: 'theirs', b: 'mine again' }) }],
    ]);
  });

  it('are left alone where nobody else changed anything', () => {
    const { changed, queue: out } = settle({ x: { version: 1, content: first } }, queue, () => {
      throw new Error('asked');
    });
    expect(changed).toBe(false);
    expect(out[0]?.id).toBe('one');
  });

  it('are checked as they are joined, and set apart as they were', () => {
    const seen: unknown[] = [];
    const { queue: out, unsaved } = settle(
      { x: { version: 2, content: theirs } },
      queue,
      byField,
      (now, changes) => {
        seen.push(now('x'), changes[0]?.content.a);
        return false;
      },
    );
    expect(seen).toEqual([theirs, 'theirs']);
    expect(out).toEqual([]);
    expect(unsaved).toEqual(queue);
  });
});
