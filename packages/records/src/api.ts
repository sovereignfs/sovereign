import { fromBase64url, toBase64url } from './bytes.js';
import type { StoredRecord } from './record.js';
import {
  appName,
  isCount,
  isKeyringText,
  isMark,
  isUuid,
  looksSealed,
  type Recognised,
  recordTarget,
  type Seen,
  SEEN_HEADER,
  seenText,
} from './shape.js';

/**
 * What the device asks the server. **An answer is read as if somebody hostile had written it:** what is not exactly what it should be is `ServerIsWrong`, and
 * nothing of it is used.
 */
export class Unreachable extends Error {
  override name = 'Unreachable';
}
/** The session is over. The book stays open; only sending waits. */
export class SignedOut extends Error {
  override name = 'SignedOut';
}
/** The person's book on the server has something in it already. */
export class NotEmpty extends Error {
  override name = 'NotEmpty';
}
/** The server knows no such book of this person's. */
export class NoSuchBook extends Error {
  override name = 'NoSuchBook';
}
export class ServerIsWrong extends Error {
  override name = 'ServerIsWrong';
}

export interface BookOnServer {
  readonly id: string;
  /** Locked by the person (`bk1`), or handed to them by another member (`bh1`). */
  readonly keyring: string;
  /** Where the app keeps epochs: the newest, and the last that was closed. */
  readonly epochs?: Epochs;
}
export interface Epochs {
  readonly newest: number;
  readonly closed: number;
}
export interface Page {
  readonly records: readonly StoredRecord[];
  readonly next: number;
  readonly more: boolean;
  readonly seq: number;
  readonly count: number;
  /** The mark of the batch `seq`. A server from before marks says none. */
  readonly mark?: string;
  /** Whether the server knows what this device has seen, if it was asked and can say. */
  readonly seen?: Recognised;
}
export interface SentResult {
  /** `unseen`: the server does not know what this device has seen, and takes nothing. */
  readonly state: 'stored' | 'already' | 'conflict' | 'full' | 'stale' | 'unseen';
  /** Records the server was asked to change and does not have. */
  readonly missing: readonly string[];
  /** With `stale`: the epochs as the server has them. */
  readonly epochs?: Epochs;
  /** With `stored` and `already`: the batch it is now. */
  readonly seen?: Seen;
}
export type RaisedResult =
  | { readonly state: 'raised' | 'already'; readonly epochs: Epochs }
  | { readonly state: 'members' | 'not_closed' };
export interface BookServer {
  books(): Promise<BookOnServer[]>;
  make(book: BookOnServer): Promise<BookOnServer>;
  /** The same, in the place of a book that never had anything in it. */
  makeInstead(book: BookOnServer, of: string): Promise<BookOnServer>;
  /** With `seen`, the newest batch this device was told of, the server says whether it knows it. */
  read(book: string, after: number, seen?: Seen): Promise<Page>;
  send(
    book: string,
    batches: readonly { id: string; records: readonly StoredRecord[] }[],
    seen?: Seen,
  ): Promise<SentResult[]>;
}
/** For a book of several people, where the app keeps epochs: what is asked besides. */
export interface SharedBookServer extends BookServer {
  /** The next epoch, with a keyring for each person in the book. */
  raise(
    book: string,
    epoch: number,
    keyrings: readonly { person: string; keyring: string }[],
  ): Promise<RaisedResult>;
  /** The person's own keyring, locked by them, holding the newest epoch. */
  setKeyring(book: string, keyring: string, epoch: number): Promise<'done' | 'stale'>;
}

const TIMEOUT_MS = 20_000;
type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

function epochsOf(value: unknown): Epochs {
  if (
    !isObject(value) ||
    !isCount(value.newest) ||
    !isWhole(value.closed) ||
    value.closed > value.newest
  )
    throw new ServerIsWrong('epochs');
  return { newest: value.newest, closed: value.closed };
}

function bookOf(value: unknown): BookOnServer {
  if (!isObject(value) || !isUuid(value.id)) throw new ServerIsWrong('a book');
  if (!isKeyringText(value.keyring)) throw new ServerIsWrong('a keyring');
  return {
    id: value.id,
    keyring: value.keyring,
    ...(value.epochs === undefined ? {} : { epochs: epochsOf(value.epochs) }),
  };
}

function recordOf(app: string, value: unknown, book: string): StoredRecord {
  if (!isObject(value)) throw new ServerIsWrong('a record');
  const { id, version, epoch, body } = value;
  if (!isUuid(id) || !isCount(version) || !isCount(epoch) || typeof body !== 'string')
    throw new ServerIsWrong('a record');
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = fromBase64url(body);
  } catch {
    throw new ServerIsWrong('a record');
  }
  // Another record in this one's place would not open either. It is not even kept.
  if (!looksSealed(recordTarget(app, book, id, version), bytes))
    throw new ServerIsWrong('a record');
  return { id, version, epoch, body: bytes };
}

export function bookServer(
  app: string,
  ask: typeof fetch = (...args) => fetch(...args),
): SharedBookServer {
  appName(app);
  /** `refusals`: what a 409 may say, and is then answered with and not thrown. */
  async function json(
    path: string,
    body?: unknown,
    refusals: readonly string[] = [],
    seen?: Seen,
  ): Promise<Fields> {
    let reply: Response;
    let value: unknown;
    try {
      reply = await ask(`/api/books${path}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(seen ? { [SEEN_HEADER]: seenText(seen) } : {}),
        },
        ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      });
      if (reply.status === 401) throw new SignedOut();
      if (reply.status >= 500 || reply.status === 408 || reply.status === 429)
        throw new Unreachable(`${reply.status}`);
      value = await reply.json();
    } catch (error) {
      if (error instanceof SignedOut || error instanceof Unreachable) throw error;
      // No answer, or one that is no JSON: a hotel's own sign-in page, for instance.
      throw new Unreachable('no answer', { cause: error });
    }
    if (reply.status === 404) throw new NoSuchBook();
    if (reply.status === 409 && isObject(value) && value.error === 'not_empty')
      throw new NotEmpty();
    if (reply.status === 409 && isObject(value) && refusals.includes(value.error as string))
      return { refused: value.error };
    if (!reply.ok || !isObject(value)) throw new ServerIsWrong(`${reply.status}`);
    return value;
  }

  return {
    async books() {
      const { books } = await json('');
      if (!Array.isArray(books)) throw new ServerIsWrong('books');
      return books.map(bookOf);
    },
    async make(book) {
      return bookOf((await json('', book)).book);
    },
    async makeInstead(book, instead) {
      const made = bookOf((await json('', { ...book, instead })).book);
      // Anything else would be sealed for another book than it is sent to.
      if (made.id !== book.id || made.keyring !== book.keyring) throw new ServerIsWrong('a book');
      return made;
    },
    async read(book, after, seen) {
      const { records, next, more, seq, count, mark, ...rest } = await json(
        `/${book}/records?after=${after}`,
        undefined,
        [],
        seen,
      );
      if (!Array.isArray(records) || !isWhole(next) || !isWhole(seq) || !isWhole(count))
        throw new ServerIsWrong('a page');
      // Going on without getting further would never end.
      if (typeof more !== 'boolean' || (more && (next <= after || next >= seq)))
        throw new ServerIsWrong('a page');
      if (mark !== undefined && mark !== null && !isMark(mark)) throw new ServerIsWrong('a page');
      const { seen: known } = rest;
      if (
        known !== undefined &&
        (!seen || (known !== 'known' && known !== 'other' && known !== 'forgotten'))
      )
        throw new ServerIsWrong('a page');
      // Asked and not answered: something on the way dropped the question. Then it is as with a server from before marks.
      const answered = !seen || known !== undefined;
      return {
        records: records.map((each) => recordOf(app, each, book)),
        next,
        more,
        seq,
        count,
        ...(mark && answered ? { mark } : {}),
        ...(known ? { seen: known as Recognised } : {}),
      };
    },
    async send(book, batches, seen) {
      const body = {
        batches: batches.map(({ id, records }) => ({
          id,
          records: records.map((record) => ({
            id: record.id,
            version: record.version,
            epoch: record.epoch,
            body: toBase64url(record.body),
          })),
        })),
      };
      const { results } = await json(`/${book}/batches`, body, [], seen);
      if (!Array.isArray(results) || results.length === 0 || results.length > batches.length)
        throw new ServerIsWrong('results');
      return results.map((result, i) => {
        if (!isObject(result) || result.batch !== batches[i]?.id)
          throw new ServerIsWrong('a result');
        const { state, missing } = result;
        if (
          state !== 'stored' &&
          state !== 'already' &&
          state !== 'conflict' &&
          state !== 'full' &&
          state !== 'stale' &&
          !(state === 'unseen' && seen)
        )
          throw new ServerIsWrong('a result');
        const stopped = state !== 'stored' && state !== 'already';
        if (stopped !== (i === results.length - 1 && (stopped || i < batches.length - 1)))
          throw new ServerIsWrong('results');
        const { seq, mark } = result;
        if (mark !== undefined && (stopped || !isMark(mark) || !isCount(seq)))
          throw new ServerIsWrong('a result');
        return {
          state: state as SentResult['state'],
          missing: Array.isArray(missing) ? missing.filter(isUuid) : [],
          ...(state === 'stale' ? { epochs: epochsOf(result.epochs) } : {}),
          ...(isMark(mark) && isCount(seq) ? { seen: { seq, mark } } : {}),
        };
      });
    },
    async raise(book, epoch, keyrings) {
      const answer = await json(`/${book}/epochs`, { epoch, keyrings }, ['members', 'not_closed']);
      if (answer.refused === 'members' || answer.refused === 'not_closed')
        return { state: answer.refused };
      const { state } = answer;
      if (state !== 'raised' && state !== 'already') throw new ServerIsWrong('an epoch');
      const epochs = epochsOf(answer.epochs);
      // Said to be made, but not this one: a lie.
      if (state === 'raised' && epochs.newest !== epoch) throw new ServerIsWrong('an epoch');
      return { state, epochs };
    },
    async setKeyring(book, keyring, epoch) {
      const answer = await json(`/${book}/keyring`, { keyring, epoch }, ['stale']);
      if (answer.refused === 'stale') return 'stale';
      if (answer.keyring !== keyring) throw new ServerIsWrong('a keyring');
      return 'done';
    },
  };
}
