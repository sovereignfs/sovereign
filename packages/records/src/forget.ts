import type { BookServer } from './api.js';
import type { OpenBook } from './open.js';
import { LIMITS } from './shape.js';
import { asState, type Rekey, sync, type SyncState } from './sync.js';

/** Requests stay far from what a server takes, since an emptied record is a few hundred bytes. */
const IN_BATCH = 50;
const IN_REQUEST = Math.min(20, LIMITS.batchesInRequest);

/**
 * **Forgets what records of a signed book were before a moment:** each `change` made before it is written over with one that no longer says what was there. So the
 * words are gone from the server, and from each device when it next syncs, while the number of records stays what it was, and a server still cannot drop one unnoticed.
 *
 * `history` then ends where the forgotten part begins, with `whole: false`. The records themselves stay as they are, and nothing that waits here is touched.
 *
 * **It goes straight to the server** and not through the queue: what was not sent is found again the next time. It is for the app to say how long the past is kept,
 * and that the book may forget it at all (`signing.forgets`).
 */
export async function forgetPast(
  book: OpenBook,
  server: BookServer,
  before: Date,
  options: { rekey?: Rekey } = {},
): Promise<SyncState> {
  const state = await sync(book, server, options);
  if (state.state !== 'same') return state;
  const batches = await book.emptied(before, IN_BATCH);
  if (batches.length === 0) return state;
  try {
    const { seen } = await book.device.read([]);
    for (let i = 0; i < batches.length; i += IN_REQUEST) {
      const results = await server.send(book.keys.book, batches.slice(i, i + IN_REQUEST), seen);
      // Another device was first, or somebody went meanwhile. Syncing puts it right, and the next time does the rest.
      if (results.some((each) => each.state !== 'stored' && each.state !== 'already')) break;
    }
  } catch (error) {
    return asState(error);
  }
  return sync(book, server, options);
}
