/**
 * Two texts compared, line by line and, within a line, word by word. Lines are compared with their line breaks, so that a text
 * that differs only in those is seen to differ. Pure: no React, no browser.
 */
import { diffSequences } from './diff';
import { splitLines, type TextLine } from './lines';

/** A stretch of lines both texts have, or lines of the first replaced by lines of the second. */
export interface LineChange {
  readonly equal: boolean;
  readonly before: readonly TextLine[];
  readonly after: readonly TextLine[];
}

/** A stretch of a line both have, or one replaced by another. */
export interface WordChange {
  readonly equal: boolean;
  readonly before: string;
  readonly after: string;
}

const whole = (lines: readonly TextLine[]) => lines.map((line) => line.text + line.ending);

export function diffLines(before: string, after: string): LineChange[] {
  const a = splitLines(before);
  const b = splitLines(after);
  return diffSequences(whole(a), whole(b)).map((run) => ({
    equal: run.equal,
    before: a.slice(run.aStart, run.aEnd),
    after: b.slice(run.bStart, run.bEnd),
  }));
}

// A word, a run of space, or one other character.
const WORDS = /[\p{L}\p{M}\p{N}_]+|\s+|[^\p{L}\p{M}\p{N}_\s]/gu;

export function diffWords(before: string, after: string): WordChange[] {
  const a: string[] = before.match(WORDS) ?? [];
  const b: string[] = after.match(WORDS) ?? [];
  return diffSequences(a, b).map((run) => ({
    equal: run.equal,
    before: a.slice(run.aStart, run.aEnd).join(''),
    after: b.slice(run.bStart, run.bEnd).join(''),
  }));
}
