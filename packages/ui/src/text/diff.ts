/**
 * Compares two sequences: Myers' algorithm in linear space (Myers 1986, §4b), over any items that compare as strings. The base of
 * the line endings an editor keeps and of comparing and merging text. Pure: no React, no browser.
 */

/** One run of a comparison: items both sides have, or items of one replaced by items of the other. */
export interface DiffRun {
  readonly equal: boolean;
  readonly aStart: number;
  readonly aEnd: number;
  readonly bStart: number;
  readonly bEnd: number;
}

export interface DiffOptions {
  /**
   * How many edits a search may take before it gives a stretch up as wholly replaced, so that two long texts with little in
   * common cannot hold a page for seconds. The result is then correct but coarser.
   */
  readonly maxEdits?: number;
}

const DEFAULT_MAX_EDITS = 4000;

/** Each distinct string as a number, so that comparing two items is comparing two integers. */
function intern(a: readonly string[], b: readonly string[]): [Int32Array, Int32Array] {
  const ids = new Map<string, number>();
  const encode = (items: readonly string[]) => {
    const out = new Int32Array(items.length);
    for (let i = 0; i < items.length; i++) {
      const item = items[i] as string;
      let id = ids.get(item);
      if (id === undefined) {
        id = ids.size;
        ids.set(item, id);
      }
      out[i] = id;
    }
    return out;
  };
  return [encode(a), encode(b)];
}

interface Snake {
  /** Where the run of equal items starts and ends, relative to the stretch searched. */
  readonly x: number;
  readonly y: number;
  readonly u: number;
  readonly v: number;
}

/** The middle snake of an optimal edit path between `a[aLo..aHi)` and `b[bLo..bHi)`, or nothing past `maxEdits`. */
function middleSnake(
  a: Int32Array,
  b: Int32Array,
  aLo: number,
  aHi: number,
  bLo: number,
  bHi: number,
  maxEdits: number,
): Snake | undefined {
  const n = aHi - aLo;
  const m = bHi - bLo;
  const delta = n - m;
  const odd = (delta & 1) !== 0;
  const max = Math.min(Math.ceil((n + m) / 2), Math.ceil(maxEdits / 2));
  const offset = max + 1;
  // Furthest x reached on each diagonal, forwards from the start and backwards from the end.
  const forward = new Int32Array(2 * max + 3);
  const backward = new Int32Array(2 * max + 3);
  for (let d = 0; d <= max; d++) {
    for (let k = -d; k <= d; k += 2) {
      const down =
        k === -d || (k !== d && (forward[offset + k - 1] ?? 0) < (forward[offset + k + 1] ?? 0));
      let x = down ? (forward[offset + k + 1] ?? 0) : (forward[offset + k - 1] ?? 0) + 1;
      let y = x - k;
      const x0 = x;
      const y0 = y;
      while (x < n && y < m && a[aLo + x] === b[bLo + y]) {
        x++;
        y++;
      }
      forward[offset + k] = x;
      const other = delta - k;
      if (odd && other >= -(d - 1) && other <= d - 1 && x + (backward[offset + other] ?? 0) >= n) {
        return { x: x0, y: y0, u: x, v: y };
      }
    }
    for (let k = -d; k <= d; k += 2) {
      const down =
        k === -d || (k !== d && (backward[offset + k - 1] ?? 0) < (backward[offset + k + 1] ?? 0));
      let x = down ? (backward[offset + k + 1] ?? 0) : (backward[offset + k - 1] ?? 0) + 1;
      let y = x - k;
      const x0 = x;
      const y0 = y;
      while (x < n && y < m && a[aHi - 1 - x] === b[bHi - 1 - y]) {
        x++;
        y++;
      }
      backward[offset + k] = x;
      const other = delta - k;
      if (!odd && other >= -d && other <= d && x + (forward[offset + other] ?? 0) >= n) {
        return { x: n - x, y: m - y, u: n - x0, v: m - y0 };
      }
    }
  }
  return undefined;
}

/**
 * The runs that turn `a` into `b`, in order, covering both wholly: equal runs and replaced ones alternate, and a replaced run may
 * be empty on one side (an insertion or a removal).
 */
export function diffSequences(
  a: readonly string[],
  b: readonly string[],
  { maxEdits = DEFAULT_MAX_EDITS }: DiffOptions = {},
): DiffRun[] {
  const [left, right] = intern(a, b);
  const runs: DiffRun[] = [];

  const push = (equal: boolean, aStart: number, aEnd: number, bStart: number, bEnd: number) => {
    if (aStart === aEnd && bStart === bEnd) return;
    const last = runs[runs.length - 1];
    if (last && last.equal === equal) {
      runs[runs.length - 1] = { ...last, aEnd, bEnd };
      return;
    }
    runs.push({ equal, aStart, aEnd, bStart, bEnd });
  };

  // An explicit stack rather than recursion: the work still to do, the next on top.
  type Job = { equal?: boolean; aLo: number; aHi: number; bLo: number; bHi: number };
  const jobs: Job[] = [{ aLo: 0, aHi: left.length, bLo: 0, bHi: right.length }];
  while (jobs.length > 0) {
    const job = jobs.pop() as Job;
    let { aLo, aHi, bLo, bHi } = job;
    if (job.equal) {
      push(true, aLo, aHi, bLo, bHi);
      continue;
    }
    let head = 0;
    while (aLo + head < aHi && bLo + head < bHi && left[aLo + head] === right[bLo + head]) head++;
    push(true, aLo, aLo + head, bLo, bLo + head);
    aLo += head;
    bLo += head;
    let tail = 0;
    while (aHi - tail > aLo && bHi - tail > bLo && left[aHi - 1 - tail] === right[bHi - 1 - tail]) {
      tail++;
    }
    aHi -= tail;
    bHi -= tail;
    const after: Job = { equal: true, aLo: aHi, aHi: aHi + tail, bLo: bHi, bHi: bHi + tail };
    const snake =
      aLo < aHi && bLo < bHi ? middleSnake(left, right, aLo, aHi, bLo, bHi, maxEdits) : undefined;
    if (!snake) {
      push(false, aLo, aHi, bLo, bHi);
      jobs.push(after);
      continue;
    }
    jobs.push(
      after,
      { aLo: aLo + snake.u, aHi, bLo: bLo + snake.v, bHi },
      {
        equal: true,
        aLo: aLo + snake.x,
        aHi: aLo + snake.u,
        bLo: bLo + snake.y,
        bHi: bLo + snake.v,
      },
      { aLo, aHi: aLo + snake.x, bLo, bHi: bLo + snake.y },
    );
  }
  return runs;
}
