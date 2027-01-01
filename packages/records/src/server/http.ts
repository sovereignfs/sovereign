import { fromBase64url, toBase64url } from '../bytes.js';
import {
  appName,
  isCount,
  isKeyringText,
  isUuid,
  LIMITS,
  looksSealed,
  recordTarget,
  type Seen,
  SEEN_HEADER,
  seenIn,
  WRAPPED_KEYRING,
} from '../shape.js';
import type { NewsHub } from './news.js';
import {
  type Batch,
  type BookLimits,
  booksOf,
  makeBook,
  peopleIn,
  raiseEpoch,
  recordsAfter,
  type RecordsDatabase,
  replaceBook,
  type SealedRecord,
  setOwnKeyring,
  storeBatch,
} from './store.js';

/** What a device says to the server about its book, and what it is told. A body that is not exactly what it should be is refused whole. */
export interface RecordsDeps {
  /** The app whose records these are, as `appName` says. A record of another is refused. */
  readonly app: string;
  /** Whether a person has one book and no more, as with a budget, or as many as they make, as with groups. */
  readonly onePerPerson: boolean;
  database(): Promise<RecordsDatabase>;
  /** **Where an app has one, devices hear at once that something is new** (`news.ts`): one for the whole server process. */
  readonly news?: NewsHub;
  /** For a test. */
  limits?: BookLimits;
}

/** Who is asking. **The app finds that out from the session,** never from the request, and checks where a change came from, before it calls a handler. */
export interface PersonContext {
  readonly request: Request;
  readonly person: { readonly id: string };
}
type Handler = (context: PersonContext) => Promise<Response>;

const refuse = (status: number, error: string) => Response.json({ error }, { status });
const NOT_FOUND = () => refuse(404, 'not_found');

class Refused extends Error {
  constructor(
    readonly status: number,
    readonly error: string,
  ) {
    super(error);
  }
}
const malformed = () => new Refused(400, 'malformed');

const refusing =
  (handler: Handler): Handler =>
  async (context) => {
    try {
      return await handler(context);
    } catch (error) {
      if (error instanceof Refused) return refuse(error.status, error.error);
      throw error;
    }
  };

/** The book in `/api/books/<book>/…`. */
function bookIn(request: Request): string {
  const [, book] = /^\/api\/books\/([^/]+)\/[a-z]+$/.exec(new URL(request.url).pathname) ?? [];
  if (!isUuid(book)) throw new Refused(404, 'not_found');
  return book;
}

/** What a device says it has seen, in a header of its own. One from before that says nothing. */
function seenBy(request: Request): Seen | undefined {
  const text = request.headers.get(SEEN_HEADER);
  if (text === null) return undefined;
  const seen = seenIn(text);
  if (!seen) throw malformed();
  return seen;
}

/** The JSON of a request that is not too large. It stops reading where the limit is, whatever the request says its length is. */
async function jsonOf(request: Request): Promise<unknown> {
  const parts: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > LIMITS.request) {
      await reader.cancel();
      throw new Refused(413, 'too_large');
    }
    parts.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw malformed();
  }
}

/** An object with these fields and no others. */
function fields<Name extends string>(
  value: unknown,
  ...names: readonly Name[]
): Record<Name, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw malformed();
  const keys = Object.keys(value);
  if (keys.length !== names.length || !names.every((name) => keys.includes(name)))
    throw malformed();
  return value as Record<Name, unknown>;
}

function listOf(value: unknown, most: number): unknown[] {
  if (!Array.isArray(value) || value.length === 0) throw malformed();
  if (value.length > most) throw new Refused(413, 'too_large');
  return value;
}

function recordOf(app: string, value: unknown, book: string): SealedRecord {
  const { id, version, epoch, body } = fields(value, 'id', 'version', 'epoch', 'body');
  if (!isUuid(id) || !isCount(version) || !isCount(epoch) || typeof body !== 'string')
    throw malformed();
  let bytes: Uint8Array;
  try {
    bytes = fromBase64url(body);
  } catch {
    throw malformed();
  }
  if (!looksSealed(recordTarget(app, book, id, version), bytes)) throw malformed();
  return { id, version, epoch, body: bytes };
}

function batchOf(app: string, value: unknown, book: string): Batch {
  const batch = fields(value, 'id', 'records');
  if (!isUuid(batch.id)) throw malformed();
  const records = listOf(batch.records, LIMITS.recordsInBatch).map((each) =>
    recordOf(app, each, book),
  );
  if (new Set(records.map(({ id }) => id)).size !== records.length) throw malformed();
  if (records.reduce((sum, { body }) => sum + body.length, 0) > LIMITS.bytesInBatch)
    throw new Refused(413, 'too_large');
  return { id: batch.id, records };
}

const sent = ({ id, version, epoch, body }: SealedRecord) => ({
  id,
  version,
  epoch,
  body: toBase64url(body),
});

export function booksRoutes(deps: RecordsDeps) {
  const app = appName(deps.app);
  /** It was stored already, so nothing that goes wrong here may change the answer: whoever is not told finds it when they next look. */
  const tell = async (book: string) => {
    if (!deps.news) return;
    try {
      deps.news.tell(await peopleIn(await deps.database(), book));
    } catch {
      // See above.
    }
  };
  return {
    /** `GET /api/books/news`: stays open, and says that something is new in one of the person's books, and never what or where. 404 where the app has no hub. */
    news: refusing(async ({ request, person }) =>
      deps.news ? deps.news.open(person.id, request.signal) : NOT_FOUND(),
    ),

    /** `GET /api/books`: the person's own, with their keys, locked. */
    list: refusing(async ({ person }) =>
      Response.json({ books: await booksOf(await deps.database(), person.id) }),
    ),

    /**
     * `POST /api/books` with an id and a keyring the device made: 201 and that book, or 200 and the one that is there already: the same one, asked for
     * twice, or the person's only one. With `instead`, the book it
     * takes the place of, which must never have had anything in it.
     */
    make: refusing(async ({ request, person }) => {
      const asked = await jsonOf(request);
      const replaces = typeof asked === 'object' && asked !== null && 'instead' in asked;
      const { id, keyring, instead } = replaces
        ? fields(asked, 'id', 'keyring', 'instead')
        : { ...fields(asked, 'id', 'keyring'), instead: undefined };
      if (!isUuid(id) || typeof keyring !== 'string' || !WRAPPED_KEYRING.test(keyring))
        throw malformed();
      if (replaces) {
        if (!isUuid(instead)) throw malformed();
        const book = await replaceBook(await deps.database(), person.id, { id, keyring }, instead);
        return book ? Response.json({ book }, { status: 201 }) : refuse(409, 'not_empty');
      }
      const result = await makeBook(await deps.database(), person.id, { id, keyring }, deps);
      if (!result) return refuse(409, 'another_id');
      return Response.json({ book: result.book }, { status: result.made ? 201 : 200 });
    }),

    /**
     * `POST /api/books/<book>/batches`: stores batches in order and says what became of each. **It stops at the first it did not store,** since what comes after
     * may rest on it. The device puts that right and sends the rest again. Where the device says what it has seen and that is not known here, nothing is stored: `unseen`.
     */
    store: refusing(async ({ request, person }) => {
      const book = bookIn(request);
      const seen = seenBy(request);
      const { batches } = fields(await jsonOf(request), 'batches');
      const all = listOf(batches, LIMITS.batchesInRequest).map((each) => batchOf(app, each, book));
      const database = await deps.database();
      const results = [];
      for (const batch of all) {
        const stored = await storeBatch(database, person.id, book, batch, {
          ...(deps.limits ? { limits: deps.limits } : {}),
          seen,
        });
        if (!stored) return NOT_FOUND();
        // Only a device that says what it has seen can go on from the mark. Another is told what it always was.
        const { mark, ...rest } = { mark: undefined, ...stored };
        results.push({
          batch: batch.id,
          ...rest,
          ...(seen && mark ? { mark } : {}),
          ...(stored.state === 'conflict' ? { standing: stored.standing.map(sent) } : {}),
        });
        if (stored.state !== 'stored' && stored.state !== 'already') break;
      }
      if (results.some(({ state }) => state === 'stored')) await tell(book);
      return Response.json({ results });
    }),

    /**
     * `POST /api/books/<book>/epochs` with the next epoch and a keyring for each person in the book: 201 when it was made, 200 and the epochs as they are when
     * another device was first, 409 when no epoch is closed or the keyrings are not for exactly the people in it. **Only where the app keeps epochs.**
     */
    raise: refusing(async ({ request, person }) => {
      const book = bookIn(request);
      const { epoch, keyrings } = fields(await jsonOf(request), 'epoch', 'keyrings');
      if (!isCount(epoch)) throw malformed();
      const given = listOf(keyrings, 1000).map((each) => {
        const { person: to, keyring } = fields(each, 'person', 'keyring');
        if (typeof to !== 'string' || to.length === 0 || to.length > 128 || !isKeyringText(keyring))
          throw malformed();
        return { person: to, keyring };
      });
      const raised = await raiseEpoch(await deps.database(), person.id, book, epoch, given);
      if (!raised) return NOT_FOUND();
      if (raised.state === 'members' || raised.state === 'not_closed')
        return refuse(409, raised.state);
      if (raised.state === 'raised') await tell(book);
      return Response.json(raised, { status: raised.state === 'raised' ? 201 : 200 });
    }),

    /**
     * `POST /api/books/<book>/keyring` with the person's own keyring, locked by them, and the newest epoch it holds: 200, or 409 `stale` when that is not the
     * newest. Only their own; nobody else's is changed here.
     */
    keyring: refusing(async ({ request, person }) => {
      const book = bookIn(request);
      const { keyring, epoch } = fields(await jsonOf(request), 'keyring', 'epoch');
      if (typeof keyring !== 'string' || !WRAPPED_KEYRING.test(keyring) || !isCount(epoch))
        throw malformed();
      const set = await setOwnKeyring(await deps.database(), person.id, book, keyring, epoch);
      if (!set) return NOT_FOUND();
      return set === 'done' ? Response.json({ keyring }) : refuse(409, 'stale');
    }),

    /** `GET /api/books/<book>/records?after=<seq>`: what is newer, a page at a time. Also whether what the device has seen is known, if it says so. */
    read: refusing(async ({ request, person }) => {
      const book = bookIn(request);
      const after = new URL(request.url).searchParams.get('after') ?? '';
      if (!/^(0|[1-9]\d{0,14})$/.test(after)) throw malformed();
      const page = await recordsAfter(
        await deps.database(),
        person.id,
        book,
        Number(after),
        seenBy(request),
      );
      if (!page) return NOT_FOUND();
      return Response.json({ ...page, records: page.records.map(sent) });
    }),
  };
}
