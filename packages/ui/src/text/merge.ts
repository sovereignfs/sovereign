/**
 * A three-way merge of text: what two people made of one text, put together. Whole lines with their line breaks, so a result is made
 * of the lines of its sources byte for byte. What both changed differently, in the same or touching lines, is a conflict, and nothing
 * is chosen for a person. Pure: no React, no browser.
 */
import { diffSequences, type DiffRun } from './diff';
import { dominantEnding, joinLines, splitLines, type TextLine } from './lines';

/**
 * - `same`: nobody changed it;
 * - `ours` or `theirs`: one side changed it, and the change is taken;
 * - `both`: both made the same change, taken once;
 * - `conflict`: both changed it, differently.
 */
export type MergePartKind = 'same' | 'ours' | 'theirs' | 'both' | 'conflict';

/** A stretch of the three texts that stand for each other. */
export interface MergePart {
  readonly kind: MergePartKind;
  readonly base: readonly TextLine[];
  readonly ours: readonly TextLine[];
  readonly theirs: readonly TextLine[];
}

export interface TextMerge {
  /** In order; the `base`, `ours` and `theirs` lines of all of them are those three texts, whole. */
  readonly parts: readonly MergePart[];
  /** How many of the parts are conflicts. */
  readonly conflicts: number;
}

/** How a person settles a conflict: one side, ours then theirs, or a text of their own. */
export type MergeChoice = 'ours' | 'theirs' | 'both' | { readonly text: string };

export interface MergeResolution {
  /** The merged text, or `null` while a conflict is open. */
  readonly text: string | null;
  /** How many conflicts have no choice yet. */
  readonly open: number;
}

const whole = (lines: readonly TextLine[]) => lines.map((line) => line.text + line.ending);

export function mergeText(base: string, ours: string, theirs: string): TextMerge {
  const original = splitLines(base);
  const left = splitLines(ours);
  const right = splitLines(theirs);
  const lines = whole(original);
  const changes = (other: readonly TextLine[]) =>
    diffSequences(lines, whole(other)).filter((run) => !run.equal);
  const sides = [changes(left), changes(right)] as const;

  const parts: MergePart[] = [];
  let conflicts = 0;
  // Where each side is in its changes, and how far its lines have shifted from the base's.
  const next = [0, 0];
  const shift = [0, 0];
  let at = 0;
  const add = (kind: MergePartKind, end: number, from: readonly number[]) => {
    parts.push({
      kind,
      base: original.slice(at, end),
      ours: left.slice(from[0], end + (shift[0] as number)),
      theirs: right.slice(from[1], end + (shift[1] as number)),
    });
  };
  const here = () => [at + (shift[0] as number), at + (shift[1] as number)];
  const peek = (side: 0 | 1): DiffRun | undefined => sides[side][next[side] as number];

  while (peek(0) || peek(1)) {
    const start = Math.min(peek(0)?.aStart ?? Infinity, peek(1)?.aStart ?? Infinity);
    if (start > at) {
      add('same', start, here());
      at = start;
    }
    // The changes of either side that overlap or touch make one stretch.
    const from = here();
    const changed = [false, false];
    let end = start;
    for (let grew = true; grew;) {
      grew = false;
      for (const side of [0, 1] as const) {
        for (let run = peek(side); run && run.aStart <= end; run = peek(side)) {
          end = Math.max(end, run.aEnd);
          shift[side] = run.bEnd - run.aEnd;
          next[side] = (next[side] as number) + 1;
          changed[side] = true;
          grew = true;
        }
      }
    }
    let kind: MergePartKind = changed[0] ? 'ours' : 'theirs';
    if (changed[0] && changed[1]) {
      const a = joinLines(left.slice(from[0], end + (shift[0] as number)));
      const b = joinLines(right.slice(from[1], end + (shift[1] as number)));
      kind = a === b ? 'both' : 'conflict';
    }
    if (kind === 'conflict') conflicts++;
    add(kind, end, from);
    at = end;
  }
  if (at < original.length) add('same', original.length, here());
  return { parts, conflicts };
}

/**
 * The text a merge makes with the choices for its conflicts, in their order. Where a stretch that ends a text without a line break
 * is followed by another, a line break is put between them.
 */
export function resolveMerge(
  merge: TextMerge,
  choices: readonly (MergeChoice | undefined)[] = [],
): MergeResolution {
  const usual = dominantEnding(merge.parts.flatMap((part) => [...part.ours, ...part.theirs]));
  let text = '';
  let conflict = 0;
  let open = 0;
  const append = (piece: string) => {
    if (!piece) return;
    if (text && !text.endsWith('\n') && !text.endsWith('\r')) text += usual;
    text += piece;
  };
  for (const part of merge.parts) {
    if (part.kind === 'same') append(joinLines(part.base));
    else if (part.kind === 'theirs') append(joinLines(part.theirs));
    else if (part.kind !== 'conflict') append(joinLines(part.ours));
    else {
      const choice = choices[conflict++];
      if (choice === undefined) open++;
      else if (choice === 'ours') append(joinLines(part.ours));
      else if (choice === 'theirs') append(joinLines(part.theirs));
      else if (choice === 'both') {
        append(joinLines(part.ours));
        append(joinLines(part.theirs));
      } else append(choice.text);
    }
  }
  return { text: open > 0 ? null : text, open };
}
