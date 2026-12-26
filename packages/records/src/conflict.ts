import { canonical } from './canonical.js';
import type { Content } from './record.js';

/**
 * What becomes of the queue when the server has something newer. Pure: no store, no key, no clock.
 *
 * - Both made the same change: this device's is dropped.
 * - They differ, and the app joins the two (`Join`): what it makes of them stands.
 * - They differ, and nobody joins them: **the one that was made later stands, and the other is kept beside it** as a record of kind `aside`, which every device sees. A wrong clock can
 *   make the wrong one stand. Nothing is lost by that, because the other can still be picked.
 * - A batch that was touched is checked again by the app's rules, whole. If it makes no sense any more, none of it is sent, and it is set apart to be shown.
 */
export interface Held {
  readonly version: number;
  /** `undefined` for a record that does not open, or is not signed by who it says. */
  readonly content: Content | undefined;
}
export interface Change extends Held {
  readonly id: string;
  readonly content: Content;
  /** What it was changed from, as the device that changed it saw it. Only a signed book knows, and a first version has none. */
  readonly from?: Content;
}
export interface QueuedBatch {
  readonly id: string;
  readonly records: readonly Change[];
}

/** Whether what a batch would make of the book makes sense. `now` is the book without the batch. */
export type Check = (
  now: (id: string) => Content | undefined,
  changes: readonly Change[],
) => boolean;

/**
 * **What an app makes of two changes to one record.** `from` is what `mine` was changed from, and `undefined` if it was the first version: then both made the
 * record, not knowing of each other. Any of the three may be a deleted record. `undefined` as the answer leaves it to the rule that the later one stands.
 *
 * It is asked only where `from` is known, so never in a book that is not signed. **It must be pure enough to be asked twice:** the queue is settled again if
 * another tab wrote in between.
 */
export type Join = (
  from: Content | undefined,
  theirs: Content,
  mine: Content,
  id: string,
) => Joined | undefined;
export interface Joined {
  /** What stands. When it was changed is set here, to the later of the two. */
  readonly content: Content;
  /** What did not stand, if somebody should see it: it is kept beside, as an `aside`. */
  readonly aside?: Content;
}

export interface Outcome {
  /** Whether anything had to change. If not, the queue is as it was. */
  readonly changed: boolean;
  /** A batch without an `id` is another one than before and needs a new one. */
  readonly queue: readonly {
    readonly id: string | undefined;
    readonly records: readonly Change[];
  }[];
  /** Batches as they were, which will not be sent. */
  readonly unsaved: readonly QueuedBatch[];
}

const what = ({ at: _at, ...rest }: Content) => canonical(rest);

/** The later of two. At the same instant it is the one whose text comes last, so that every device decides alike. */
const isLater = (a: Content, b: Content) => (a.at === b.at ? what(a) > what(b) : a.at > b.at);

export const asideOf = (of: string, content: Content, stands: Content): Content => ({
  k: 'aside',
  f: 1,
  at: stands.at,
  of,
  was: content,
});

export function settleQueue(
  held: (id: string) => Held | undefined,
  queue: readonly QueuedBatch[],
  check: Check,
  newId: () => string,
  join?: Join,
): Outcome {
  /**
   * What the server and the batches before make of each record. `theirs` while it is something this device had not seen when it wrote, which what was joined
   * stays: a later change in the queue was made on this device's own version, without what came from the others.
   */
  let heads = new Map<string, Held & { theirs: boolean }>();
  const headOf = (from: typeof heads, change: Change) => {
    const known = from.get(change.id);
    if (known) return known;
    const { version = 0, content } = held(change.id) ?? {};
    return { version, content, theirs: version !== change.version - 1 };
  };
  let changed = false;
  const out: { id: string | undefined; records: Change[] }[] = [];
  const unsaved: QueuedBatch[] = [];

  for (const batch of queue) {
    const next = new Map(heads);
    const records: Change[] = [];
    const asides: Change[] = [];
    let touched = false;
    const setAside = (id: string, content: Content, stands: Content) =>
      asides.push({ id: newId(), version: 1, content: asideOf(id, content, stands) });

    for (const change of batch.records) {
      const { id, content } = change;
      const head = headOf(next, change);
      if (head.theirs && head.content && what(head.content) === what(content)) {
        touched = true;
        next.set(id, { ...head, theirs: false });
        continue;
      }
      const known = change.version === 1 || change.from !== undefined;
      if (join && known && head.theirs && head.content) {
        const { from } = change;
        // Nothing came in between after all: this device's change goes on top as it is.
        const joined =
          from && what(from) === what(head.content)
            ? { content }
            : join(from, head.content, content, id);
        if (joined) {
          touched = true;
          const at = head.content.at > content.at ? head.content.at : content.at;
          const stands = { ...joined.content, at };
          if (joined.aside) setAside(id, joined.aside, stands);
          if (what(stands) === what(head.content)) {
            next.set(id, head);
            continue;
          }
          const version = head.version + 1;
          records.push({ id, version, content: stands });
          next.set(id, { version, content: stands, theirs: true });
          continue;
        }
      }
      if (head.theirs && head.content && !isLater(content, head.content)) {
        touched = true;
        setAside(id, content, head.content);
        next.set(id, head);
        continue;
      }
      if (head.theirs && head.content) setAside(id, head.content, content);
      const version = head.version + 1;
      if (version !== change.version || head.theirs) touched = true;
      records.push({ id, version, content });
      next.set(id, { version, content, theirs: false });
    }

    if (!touched) {
      out.push({ id: batch.id, records });
      heads = next;
      continue;
    }
    changed = true;
    const now = (id: string) => (heads.has(id) ? heads.get(id) : held(id))?.content;
    if (records.length > 0 && !check(now, records)) {
      unsaved.push(batch);
      // The batch is out, but what the others wrote is still news to the batches after it.
      for (const change of batch.records)
        if (!heads.has(change.id)) heads.set(change.id, headOf(heads, change));
      continue;
    }
    heads = next;
    if (records.length + asides.length > 0)
      out.push({ id: undefined, records: [...records, ...asides] });
  }
  return { changed, queue: out, unsaved };
}
