import type { Change as Queued, Check, Held, Join } from './conflict.js';
import { type Device, type SealedNote, stampOf, type WaitingBatch } from './device.js';
import { newId } from './ids.js';
import type { BookKeys } from './keyring.js';
import { IN_NOTE, type Noted, openNote, type Past, pastOf, sealNote } from './past.js';
import { type Content, isContent, openRecord, sealRecord, type StoredRecord } from './record.js';
import { DoesNotOpen } from './seal.js';
import {
  CHANGE,
  changeOf,
  isEmptied,
  isSignedBy,
  openSigned,
  type Place,
  sealSigned,
  type Signed,
  type Signer,
  wasOf,
} from './sign.js';

/** Told which records are another than before, so that other tabs look at them again. */
export type Told = (ids: readonly string[]) => void;

/** What a person changed: a record, whole, as it is to be. When it was changed is added here. */
export interface Change {
  readonly id: string;
  readonly content: { readonly k: string; readonly f: number } & Omit<Content, 'at'>;
}

/** The change makes no sense in this book, and nothing of it was kept. */
export class MakesNoSense extends Error {
  override name = 'MakesNoSense';
}

/** A record that was deleted. It stays, so that a server cannot delete one unnoticed. */
export const DELETED = { k: 'deleted', f: 1 } as const;

/** Half of what the server takes, since settling a conflict can add as many again. */
export const MOST = { records: 50, bytes: 1024 * 1024 };
/** The same in a book that is signed, where a change can also bring what was there before. */
export const MOST_SIGNED = 33;

/** For a book of several people. Without it nothing is signed and nothing is asked. */
export interface Signing {
  readonly signer: Signer;
  /**
   * The public keys of a member, from the book itself, so that all devices agree. `now` gives a record **whether or not it is signed by who it says,** since the
   * members' own records are what everything else is checked with; `proven` says whether it is, as far as is known yet.
   *
   * **It is asked again until nothing more is proven,** from nothing proven each time the book changes, so a key can rest on a record that rests on another key,
   * and a chain is only as good as its first link. For that it must never give fewer keys because more is proven.
   */
  readonly keysOf: (
    member: string,
    now: (id: string) => Content | undefined,
    proven: (id: string) => boolean,
  ) => readonly string[];
  /**
   * **Opens what records were before only when `history` asks for it,** which makes a book with a long past open in about half the time. An app that sets it
   * agrees to this: records of kind `change` are never among `records`, `writerOf` and `keysOf` know nothing of them, and one that is not signed by who it says is
   * not in `unproven`. `history` checks each one it uses, as strictly as ever, and says that a step is missing where one fails.
   */
  readonly pastWhenAsked?: boolean;
  /**
   * **Lets what records were before be forgotten** (`forgetPast`): a `change` that was written over with an empty one then counts. Without it, as is right for most books
   * of several people, one that somebody emptied is in `unproven`, so that nobody takes away unnoticed what another wrote. All apps that open the book must agree.
   */
  readonly forgets?: boolean;
}
/** A version of a record: what it was, who wrote it, and when by their clock. */
export interface Version {
  readonly version: number;
  readonly by: string;
  readonly content: Content;
}

interface Known extends Signed {
  readonly version: number;
  readonly stamp: string;
}
interface Based {
  readonly version: number;
  readonly stamp: string;
  /** `undefined` if it does not open, or was left closed (`past`). */
  readonly signed: Signed | undefined;
  /** For a record that says what another was before, in a book that opens those only when asked. */
  readonly past?: Past | undefined;
  /** The keys it was checked with, and what came out, for the last few. */
  checked?: Map<string, boolean>;
  good: boolean;
}

/** Records opened in one go, before the page gets its turn. */
const SLICE = 1000;

/**
 * The book, open in memory, which is what screens read. It shows what the server has with this device's own changes on top, sent or not, at once.
 */
export class OpenBook {
  /** What the server has, as far as this device knows. */
  private readonly base = new Map<string, Based>();
  private queue: {
    n: number;
    id: string;
    /** Whether a change may still take its place. */
    unsent: boolean;
    records: (Known & { id: string })[];
  }[] = [];
  private readonly shown = new Map<string, Content>();
  private readonly listeners = new Set<() => void>();
  private revision = 0;
  /** What the notes on the device say, until everything was looked at once. */
  private noted: ReadonlyMap<string, Noted> = new Map();
  /** What is to be noted, once there is enough for a note. */
  private toNote: [string, Noted][] = [];
  /** One refresh or change at a time, in this tab. */
  private turn: Promise<unknown> = Promise.resolve();
  /** Batches that could not be saved, and records that do not open. Both are for the person to be told. */
  unsaved = 0;
  readonly broken = new Set<string>();
  /** Records that open and are not signed by who they say, or by nobody the book knows. They are not among `records`. */
  readonly unproven = new Set<string>();

  private constructor(
    readonly device: Device,
    private current: BookKeys,
    private readonly now: () => number,
    private readonly told: Told,
    /** The app's rules, for this device's changes and for what becomes of them when somebody else was first. */
    readonly check: Check,
    /** What the app makes of two changes to one record, if it has a rule of its own. Asked in a signed book only. */
    readonly join: Join | undefined,
    private readonly signing: Signing | undefined,
  ) {}

  static async open(
    device: Device,
    keys: BookKeys,
    {
      now = Date.now,
      told = () => undefined,
      check = () => true,
      join,
      signing,
    }: { now?: () => number; told?: Told; check?: Check; join?: Join; signing?: Signing } = {},
  ): Promise<OpenBook> {
    const book = new OpenBook(device, keys, now, told, check, join, signing);
    await book.readNotes();
    await book.refresh();
    book.noted = new Map();
    return book;
  }

  /** The book's keys: what is sealed is sealed under the newest epoch of them. */
  get keys(): BookKeys {
    return this.current;
  }

  /**
   * **Newer keys, after a new epoch was made:** the same app and book, with every epoch there was and at least one more. What is waiting is sealed again under
   * the newest, and what did not open before is opened again. False, and nothing changed, for keys that are not newer.
   */
  useKeys(keys: BookKeys): Promise<boolean> {
    return this.inTurn(async () => {
      const now = this.current;
      if (keys.app !== now.app || keys.book !== now.book || keys.epoch <= now.epoch) return false;
      if ([...now.records.keys()].some((epoch) => !keys.records.has(epoch))) return false;
      this.current = keys;
      for (;;) {
        const before = this.queued();
        const past = new Map<string, Signed>();
        const sealed: { id: string; records: readonly StoredRecord[] }[] = [];
        for (const { records } of before)
          sealed.push({ id: newId(), records: await this.seal(records, past) });
        if (
          await this.device.requeue(
            before.map(({ n }) => n),
            sealed,
            [],
          )
        )
          break;
        await this.look();
      }
      // What did not open was kept as such, by its stamp: it is opened again with the newer keys.
      for (const id of this.broken) this.base.delete(id);
      this.broken.clear();
      await this.look();
      this.told([]);
      return true;
    });
  }

  /** Every record there is, but not the deleted ones. */
  get records(): ReadonlyMap<string, Content> {
    return this.shown;
  }
  /** A number that is another one after every change, for a screen to know that it has to look again. */
  get version(): number {
    return this.revision;
  }
  get waiting(): number {
    return this.queue.length;
  }
  private isProven = (id: string): boolean => this.base.get(id)?.good === true;

  /** For settling the queue. */
  held = (id: string): Held | undefined => {
    const known = this.base.get(id);
    return known && { version: known.version, content: this.contentOf(known) };
  };
  /** Without what the book itself wrote beside each change, which is written anew if the change is. What each was changed from is taken out of it. */
  queued(): readonly { n: number; id: string; records: readonly (Known & Queued)[] }[] {
    if (!this.signing) return this.queue;
    return this.queue.map((batch) => ({
      ...batch,
      records: batch.records.flatMap((each) => {
        if (each.content.k === CHANGE) return [];
        const change = batch.records.find(
          ({ content: { k, of, version } }) =>
            k === CHANGE && of === each.id && version === each.version,
        );
        const from = change && wasOf(change.content)?.content;
        return [from ? { ...each, from } : each];
      }),
    }));
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.turn.then(work, work);
    this.turn = turn.catch(() => undefined);
    return turn;
  }

  /** Looks at the store again: at these records and the queue, or at everything. */
  refresh(ids?: Iterable<string>): Promise<void> {
    return this.inTurn(() => this.look(ids));
  }

  private async look(ids?: Iterable<string>): Promise<void> {
    const touched = new Set(ids);
    for (const { records: some } of this.queue) for (const { id } of some) touched.add(id);
    // Those that were waiting too: one that was sent since has left the queue, and is found only among the records.
    const { records, waiting, unsaved } = await this.device.read(ids && touched);
    for (let i = 0; i < records.length; i += SLICE) {
      await Promise.all(
        records.slice(i, i + SLICE).map(async (record) => {
          const before = this.base.get(record.id);
          const stamp = stampOf(record);
          if (before?.stamp === stamp) return;
          const note = this.noted.get(record.id);
          const known = note?.stamp === stamp ? note : undefined;
          const signed = known ? undefined : await this.opened(record);
          const past =
            known ??
            (this.signing?.pastWhenAsked && signed
              ? pastOf(record, signed.content, this.signing.forgets)
              : undefined);
          this.base.set(record.id, {
            version: record.version,
            stamp,
            signed: past ? undefined : signed,
            past,
            good: signed !== undefined && !this.signing,
          });
          if (past && !known) this.toNote.push([record.id, { ...past, stamp }]);
          if (signed || known) this.broken.delete(record.id);
          else this.broken.add(record.id);
          touched.add(record.id);
        }),
      );
    }
    await this.writeNotes();
    for (const id of await this.prove()) touched.add(id);
    const known = new Map(
      this.queue.flatMap(({ records: some }) => some).map((each) => [each.stamp, each]),
    );
    this.queue = await Promise.all(
      waiting.map(async (batch: WaitingBatch) => ({
        n: batch.n,
        id: batch.id,
        unsent: batch.unsent === true,
        records: await Promise.all(
          batch.records.map(async (record) => {
            touched.add(record.id);
            const stamp = stampOf(record);
            const found = known.get(stamp);
            if (found) return found;
            // Sealed on this device with this key: if it does not open, the store is damaged, and guessing would make it worse.
            const signed = await this.read(record);
            return { id: record.id, version: record.version, stamp, ...signed };
          }),
        ),
      })),
    );
    this.unsaved = unsaved;
    this.show(touched);
  }

  private async readNotes(): Promise<void> {
    if (!this.signing?.pastWhenAsked) return;
    const noted = new Map<string, Noted>();
    const drop: string[] = [];
    const read: { id: string; entries: [string, Noted][] }[] = [];
    for (const note of await this.device.notes()) {
      const entries = await openNote(this.keys, note);
      // Under a key that another tab has and this one not yet.
      if (entries || this.keys.records.has(note.epoch))
        read.push({ id: note.id, entries: entries ?? [] });
    }
    // Notes come in no order, and a record that was emptied since has two: the one of its newest version is the one to go by.
    const versionOf = ({ stamp }: Noted) => parseInt(stamp, 10);
    for (const [id, entry] of read.flatMap(({ entries }) => entries)) {
      const other = noted.get(id);
      if (!other || versionOf(entry) > versionOf(other)) noted.set(id, entry);
    }
    const taken = new Set<string>();
    for (const { id: note, entries } of read) {
      const others = entries.filter(
        ([id, { stamp }]) => !taken.has(id) && noted.get(id)?.stamp === stamp,
      );
      for (const [id] of others) taken.add(id);
      // Two tabs that read the same from the server note the same. A note that says little of its own is written anew with what is next.
      if (others.length > IN_NOTE / 2) continue;
      drop.push(note);
      this.toNote.push(...others);
    }
    this.noted = noted;
    if (drop.length > 0) await this.keepNotes([], drop);
  }

  private async writeNotes(): Promise<void> {
    if (this.toNote.length < IN_NOTE) return;
    const full: ReturnType<typeof sealNote>[] = [];
    const count = Math.floor(this.toNote.length / IN_NOTE) * IN_NOTE;
    for (let i = 0; i < count; i += IN_NOTE)
      full.push(sealNote(this.keys, this.toNote.slice(i, i + IN_NOTE)));
    this.toNote = this.toNote.slice(count);
    await this.keepNotes(await Promise.all(full));
  }

  /** The book is the same without its notes, only slower to open: a full disk, say, must not keep it shut. */
  private async keepNotes(add: readonly SealedNote[], drop?: readonly string[]): Promise<void> {
    try {
      await this.device.note(this.keys.book, add, drop);
    } catch {
      // Whatever has no note is opened next time.
    }
  }

  private contentOf({ good, signed }: Based): Content | undefined {
    return good ? signed?.content : undefined;
  }

  private async read(record: StoredRecord): Promise<Signed> {
    return this.signing
      ? openSigned(this.keys, record)
      : { content: await openRecord(this.keys, record), proof: undefined };
  }

  /** Asks of every record whether its writer signed it, if that was not asked yet with the keys that are theirs now. Gives those that came out another way. */
  private async prove(): Promise<string[]> {
    const { signing } = this;
    if (!signing) return [];
    const raw = (id: string) => this.base.get(id)?.signed?.content;
    // From nothing, so that records which only vouch for each other prove nothing.
    const proven = new Set<string>();
    const isProven = (id: string) => proven.has(id);
    for (;;) {
      const keysOf = new Map<string, { list: readonly string[]; text: string }>();
      const due: [string, Based, readonly string[], string][] = [];
      for (const [id, known] of this.base) {
        const by = known.signed?.proof?.by;
        if (proven.has(id) || by === undefined) continue;
        let theirs = keysOf.get(by);
        if (!theirs) {
          const list = signing.keysOf(by, raw, isProven);
          theirs = { list, text: list.join() };
          keysOf.set(by, theirs);
        }
        due.push([id, known, theirs.list, theirs.text]);
      }
      let more = false;
      for (let i = 0; i < due.length; i += SLICE)
        await Promise.all(
          due.slice(i, i + SLICE).map(async ([id, known, list, text]) => {
            const { signed, version } = known;
            known.checked ??= new Map();
            let good = known.checked.get(text);
            if (good === undefined) {
              good =
                signed !== undefined &&
                // What was before is written once, and after that only emptied.
                !(
                  signed.content.k === CHANGE &&
                  version > 1 &&
                  !(signing.forgets && isEmptied(signed.content))
                ) &&
                (await isSignedBy(this.keys, { id, version }, signed, list));
              if (known.checked.size >= 4) known.checked.clear();
              known.checked.set(text, good);
            }
            if (good) {
              proven.add(id);
              more = true;
            }
          }),
        );
      if (!more) break;
    }
    const other: string[] = [];
    for (const [id, known] of this.base) {
      const good = proven.has(id);
      if (good !== known.good) other.push(id);
      known.good = good;
      if (known.signed && !good) this.unproven.add(id);
      else this.unproven.delete(id);
    }
    return other;
  }

  private async opened(record: StoredRecord): Promise<Signed | undefined> {
    try {
      return await this.read(record);
    } catch (error) {
      if (error instanceof DoesNotOpen) return undefined;
      throw error;
    }
  }

  private show(ids: Iterable<string>): void {
    const mine = new Map<string, Content>();
    for (const { records } of this.queue)
      for (const { id, content } of records) mine.set(id, content);
    for (const id of ids) {
      const content = mine.get(id) ?? this.held(id)?.content;
      const hidden = content?.k === CHANGE && this.signing?.pastWhenAsked;
      if (!content || content.k === DELETED.k || hidden) this.shown.delete(id);
      else this.shown.set(id, content);
    }
    this.revision += 1;
    for (const listener of this.listeners) listener();
  }

  /** The newest there is of a record, in `queue` or else from the server. */
  private headOf(id: string, queue = this.queue): Held | undefined {
    for (const { records } of queue.toReversed()) {
      const found = records.find((each) => each.id === id);
      if (found) return found;
    }
    return this.held(id);
  }

  private stampOfHead(id: string): string | undefined {
    const mine = this.queue.flatMap(({ records }) => records).findLast((each) => each.id === id);
    return (mine ?? this.base.get(id))?.stamp;
  }

  /**
   * **A change that takes the place of the newest batch waiting,** if that was never sent and has exactly the same records: with the versions that batch had, so
   * that the server sees one more than it holds. `undefined` if there is no such batch, or in a signed book, where every version is part of the history.
   *
   * What is sent then is one step, from what was there before the batch, and the app's rules must allow that one too: each of two may make sense and both in
   * one not. If they do not, the change waits as a batch of its own.
   */
  private joined(made: readonly Queued[]): { n: number; made: readonly Queued[] } | undefined {
    const newest = this.queue.at(-1);
    if (this.signing || !newest?.unsent || newest.records.length !== made.length) return undefined;
    const joined: Queued[] = [];
    for (const change of made) {
      const before = newest.records.find(({ id }) => id === change.id);
      if (!before) return undefined;
      joined.push({ ...change, version: before.version });
    }
    const rest = this.queue.slice(0, -1);
    if (!this.check((id) => this.headOf(id, rest)?.content, joined)) return undefined;
    return { n: newest.n, made: joined };
  }

  /** The newest version there is of a record with its signature, good or not: what a change of it replaces. */
  private signedHead(id: string): Signed | undefined {
    for (const { records } of this.queue.toReversed()) {
      const found = records.find((each) => each.id === id);
      if (found) return found;
    }
    return this.base.get(id)?.signed;
  }

  /** Who wrote a record as it is now, if that is known. In a book that is not signed it never is. */
  writerOf(id: string): string | undefined {
    const mine = this.queue.flatMap(({ records }) => records).findLast((each) => each.id === id);
    if (mine) return mine.proof?.by;
    const known = this.base.get(id);
    return known?.good ? known.signed?.proof?.by : undefined;
  }

  /**
   * Every version of a record, the newest first, deleted or not. **Each step is proven:** what was before a version is believed only from whoever wrote that version,
   * and only with the signature of whoever wrote the one before. `whole` is false if a step is missing, which an app that was tampered with can cause.
   */
  async history(id: string): Promise<{ versions: Version[]; whole: boolean }> {
    const { signing } = this;
    const versions: Version[] = [];
    let version = this.headOf(id)?.version ?? 0;
    let signed = this.writerOf(id) === undefined ? undefined : this.signedHead(id);
    if (!signing || !signed) return { versions, whole: false };
    const raw = (each: string) => this.signedHead(each)?.content;
    const changes = (await this.changesOf(id)).sort(([a], [b]) => (a < b ? -1 : 1));
    while (signed?.proof) {
      const { by } = signed.proof;
      versions.push({ version, by, content: signed.content });
      if (version === 1) return { versions, whole: true };
      const place: Place = { id, version: version - 1 };
      signed = undefined;
      for (const [, content, writer] of changes) {
        if (content.version !== version || writer !== by) continue;
        const was = wasOf(content);
        if (!was?.proof || !isContent(was.content)) continue;
        const theirs = signing.keysOf(was.proof.by, raw, this.isProven);
        if (!(await isSignedBy(this.keys, place, was, theirs))) continue;
        signed = was;
        break;
      }
      version -= 1;
    }
    return { versions, whole: false };
  }

  /** What says what a record was before, with who wrote that, as far as it is proven. What was left closed is opened and checked now. */
  private async changesOf(id: string): Promise<[string, Content, string | undefined][]> {
    const { signing } = this;
    if (!signing?.pastWhenAsked)
      return [...this.shown]
        .filter(([, content]) => content.k === CHANGE && content.of === id)
        .map(([change, content]) => [change, content, this.writerOf(change)]);
    const found = new Map<string, [string, Content, string | undefined]>();
    // This device wrote these itself.
    for (const { records } of this.queue)
      for (const { id: change, content, proof } of records)
        if (content.k === CHANGE && content.of === id)
          found.set(change, [change, content, proof?.by]);
    const closed = [...this.base].flatMap(([change, { past }]) =>
      past?.of === id && !found.has(change) ? [change] : [],
    );
    if (closed.length === 0) return [...found.values()];
    const { records } = await this.device.read(closed);
    await Promise.all(
      records.map(async (record) => {
        const signed = await this.opened(record);
        if (!signed) {
          this.broken.add(record.id);
          return;
        }
        const { content, proof } = signed;
        // Written over since it was noted, so it says nothing any more.
        if (!proof || !pastOf(record, content)) return;
        const theirs = signing.keysOf(
          proof.by,
          (each) => this.base.get(each)?.signed?.content,
          this.isProven,
        );
        if (await isSignedBy(this.keys, record, signed, theirs))
          found.set(record.id, [record.id, content, proof.by]);
      }),
    );
    return [...found.values()];
  }

  /**
   * For `forgetPast`: every `change` the server has that was made before a moment, as it is once it no longer says what was there, in batches. Nothing is changed here.
   * One that was emptied before is known by its version and not opened again.
   */
  async emptied(before: Date, inBatch: number): Promise<{ id: string; records: StoredRecord[] }[]> {
    const { signing } = this;
    if (!signing?.forgets) throw new TypeError('this book does not forget');
    const full = [...this.base].flatMap(([id, { version, past, signed }]) =>
      version === 1 && (past ?? signed?.content.k === CHANGE) ? [id] : [],
    );
    const { records } = await this.device.read(full);
    const old: { id: string; content: Content }[] = [];
    for (let i = 0; i < records.length; i += SLICE)
      await Promise.all(
        records.slice(i, i + SLICE).map(async (record) => {
          // Another tab may have read it again since.
          if (record.version !== 1) return;
          const content = (await this.opened(record))?.content;
          if (content?.k !== CHANGE || !(Date.parse(content.at) < before.getTime())) return;
          const { of, version, at } = content;
          const emptied = changeOf(of as string, version as number, at, undefined) as Content;
          old.push({ id: record.id, content: emptied });
        }),
      );
    const batches: { id: string; records: StoredRecord[] }[] = [];
    for (let i = 0; i < old.length; i += inBatch)
      batches.push({
        id: newId(),
        records: await Promise.all(
          old
            .slice(i, i + inBatch)
            .map(
              async ({ id, content }) =>
                (await sealSigned(this.keys, { id, version: 2 }, content, signing.signer)).record,
            ),
        ),
      });
    return batches;
  }

  /**
   * Whether a batch in the queue still says rightly what was there before it, now that the ones in `past` come first. It does not if somebody else had made the same
   * change as the batch before, whose version then stands.
   */
  follows(records: readonly { id: string; version: number }[], past: ReadonlyMap<string, Signed>) {
    if (!this.signing) return true;
    const queued = this.queue.flatMap(({ records: some }) => some);
    return records.every(({ id, version }) => {
      if (version === 1) return true;
      const change = queued.find(
        ({ content }) => content.k === CHANGE && content.of === id && content.version === version,
      );
      const now = past.get(id) ?? this.base.get(id)?.signed;
      return change && wasOf(change.content)?.proof?.sig === now?.proof?.sig;
    });
  }

  /**
   * Seals what belongs together, and in a signed book signs it and adds what each record was before. `before` holds what was sealed so far and is not stored yet,
   * and is added to.
   */
  async seal(records: readonly Queued[], before = new Map<string, Signed>()) {
    const { signing } = this;
    if (!signing)
      return Promise.all(
        records.map(({ content, ...place }) => sealRecord(this.keys, place, content)),
      );
    const sealed = await Promise.all(
      records.map(async ({ id, version, content }) => {
        const all = [sealSigned(this.keys, { id, version }, content, signing.signer)];
        if (version > 1) {
          const was = before.get(id) ?? this.base.get(id)?.signed;
          const change = changeOf(id, version, content.at, was);
          all.push(
            sealSigned(this.keys, { id: newId(), version: 1 }, change as Content, signing.signer),
          );
        }
        const [own, ...others] = await Promise.all(all);
        if (!own) throw new Error('nothing was sealed');
        return { id, content, proof: own.proof, records: [own, ...others] };
      }),
    );
    for (const { id, content, proof } of sealed) before.set(id, { content, proof });
    return sealed.flatMap(({ records: some }) => some.map(({ record }) => record));
  }

  /**
   * Makes a change: what `make` returns belongs together, and is kept whole or not at all. It is on the screen and in the queue when this resolves; sending it
   * is somebody else's work.
   *
   * `make` is given the book as it is, and **may be asked again** if another tab changed one of the same records in between.
   *
   * A change of the same records as the newest one waiting takes its place, if that was never sent (`joined`). `waiting` then stays as it was.
   */
  change(make: (records: ReadonlyMap<string, Content>) => readonly Change[]): Promise<void> {
    return this.inTurn(async () => {
      for (;;) {
        const changes = make(this.shown);
        if (changes.length === 0) return;
        if (
          changes.length > (this.signing ? MOST_SIGNED : MOST.records) ||
          new Set(changes.map(({ id }) => id)).size < changes.length
        )
          throw new RangeError('too many records in one change, or one of them twice');
        if (
          this.signing &&
          changes.some(({ id, content }) => CHANGE === content.k || this.isChange(id))
        )
          throw new TypeError('what a record was before is written by the book, once');
        const made = changes.map(({ id, content }) => {
          const head = this.headOf(id);
          // Later than what it replaces, even if the clock says otherwise.
          const at = Math.max(this.now(), head?.content ? Date.parse(head.content.at) + 1 : 0);
          return {
            id,
            // Above the server's too: what is waiting may be behind it until the queue is put right.
            version: Math.max(head?.version ?? 0, this.base.get(id)?.version ?? 0) + 1,
            content: { ...content, at: new Date(at).toISOString() } as Content,
          };
        });
        if (!this.check((id) => this.headOf(id)?.content, made)) throw new MakesNoSense();
        const before = new Map<string, Signed>();
        for (const { id } of made) {
          const head = this.signedHead(id);
          if (head) before.set(id, head);
        }
        const stamps = new Map<string, string>();
        for (const { id } of made) {
          const stamp = this.stampOfHead(id);
          if (stamp !== undefined) stamps.set(id, stamp);
        }
        const joined = this.joined(made);
        const records = await this.seal(joined?.made ?? made, before);
        if (records.reduce((sum, { body }) => sum + body.length, 0) > MOST.bytes)
          throw new RangeError('too much in one change');
        const kept = await this.device.append(
          { id: newId(), records, ...(this.signing ? {} : { unsent: true }) },
          { stamps, instead: joined?.n },
        );
        const ids = changes.map(({ id }) => id);
        await this.look(ids);
        if (!kept) continue;
        this.told(ids);
        return;
      }
    });
  }

  private isChange(id: string): boolean {
    return this.base.get(id)?.past !== undefined || this.signedHead(id)?.content.k === CHANGE;
  }

  /** What could not be saved, opened again to be looked at. */
  async notSaved(): Promise<{ n: number; records: { id: string; content: Content }[] }[]> {
    return Promise.all(
      (await this.device.unsaved()).map(async ({ n, records }) => ({
        n,
        records: await Promise.all(
          records.map(async (record) => ({
            id: record.id,
            content: (await this.read(record)).content,
          })),
        ).then((all) => all.filter(({ content }) => !this.signing || content.k !== CHANGE)),
      })),
    );
  }

  /** The person has seen it and does not need it, or it was saved after all. */
  async forgetNotSaved(n: number): Promise<void> {
    await this.device.forgetUnsaved(n);
    await this.refresh([]);
    this.told([]);
  }

  /** Tells the other tabs, after this one changed the store. */
  tell(ids: readonly string[]): void {
    this.told(ids);
  }
}
