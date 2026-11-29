'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { diffLines, diffWords, type WordChange } from '../../text/compare';
import type { TextLine } from '../../text/lines';
import styles from './CompareView.module.css';

export interface CompareViewProps {
  /** The earlier text, shown first. */
  before: string;
  /** The later text. */
  after: string;
  /** What the two are called. */
  beforeLabel?: string;
  afterLabel?: string;
  /**
   * `auto` (default) shows the two side by side, and one under the other on a phone; `stacked` shows them one under the other at
   * any width.
   */
  layout?: 'auto' | 'stacked';
  /** How many unchanged lines are shown around a change; the rest are folded away. `null` shows every line. Default 3. */
  context?: number | null;
  className?: string;
}

interface Cell {
  readonly number: number;
  readonly line: TextLine;
  /** The words of a changed line that has another to be compared with. */
  readonly words?: readonly WordChange[];
}

interface Row {
  readonly before?: Cell;
  readonly after?: Cell;
}

interface Block {
  readonly equal: boolean;
  readonly rows: readonly Row[];
}

const ENDINGS = { '\n': 'LF', '\r\n': 'CRLF', '\r': 'CR', '': 'no line break' } as const;

/** Whether two lines have enough words in common for marking the different ones to help. */
function alike(words: readonly WordChange[]): boolean {
  let same = 0;
  let all = 0;
  for (const word of words) {
    const length = Math.max(word.before.trim().length, word.after.trim().length);
    if (word.equal) same += length;
    all += length;
  }
  return all > 0 && same / all >= 0.3;
}

function blocksOf(before: string, after: string): Block[] {
  let left = 0;
  let right = 0;
  return diffLines(before, after).map((change) => {
    const rows: Row[] = [];
    const count = Math.max(change.before.length, change.after.length);
    for (let i = 0; i < count; i++) {
      const a = change.before[i];
      const b = change.after[i];
      const words = !change.equal && a && b ? diffWords(a.text, b.text) : undefined;
      const marked = words && alike(words) ? words : undefined;
      rows.push({
        before: a && { number: ++left, line: a, words: marked },
        after: b && { number: ++right, line: b, words: marked },
      });
    }
    return { equal: change.equal, rows };
  });
}

/** A line's text, with the words that differ marked; and, where two lines read alike, how their line breaks differ. */
function Content({ cell, other, side }: { cell: Cell; other?: Cell; side: 'before' | 'after' }) {
  const Mark = side === 'before' ? 'del' : 'ins';
  const sameWords = other !== undefined && other.line.text === cell.line.text;
  return (
    <span className={styles.text}>
      {cell.words
        ? cell.words.map((word, index) => {
            const text = word[side];
            if (word.equal || !text) return <Fragment key={index}>{text}</Fragment>;
            return (
              <Mark key={index} className={styles.word}>
                {text}
              </Mark>
            );
          })
        : cell.line.text}
      {sameWords && other.line.ending !== cell.line.ending && (
        <span className={styles.ending}>{ENDINGS[cell.line.ending]}</span>
      )}
    </span>
  );
}

/**
 * CompareView — two texts side by side, the changed lines and words marked, and one under the other on a phone. It compares line by
 * line with line breaks, so texts that differ only in those are seen to differ. To resolve two changes to one text, use `MergeView`.
 */
export function CompareView({
  before,
  after,
  beforeLabel = 'Before',
  afterLabel = 'After',
  layout = 'auto',
  context = 3,
  className,
}: CompareViewProps) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const blocks = blocksOf(before, after);
  const changed = blocks.some((block) => !block.equal);

  const row = ({ before: a, after: b }: Row, equal: boolean, key: string) => (
    <div className={styles.row} data-equal={equal || undefined} role="row" key={key}>
      {(['before', 'after'] as const).map((side) => {
        const cell = side === 'before' ? a : b;
        const other = side === 'before' ? b : a;
        const word = side === 'before' ? 'Removed' : 'Added';
        if (!cell) {
          return <div key={side} className={styles.blank} data-side={side} role="cell" />;
        }
        return (
          <div
            key={side}
            className={styles.cell}
            data-side={side}
            data-change={equal ? undefined : side === 'before' ? 'removed' : 'added'}
            role="cell"
          >
            <span className={styles.number} aria-hidden="true">
              {cell.number}
            </span>
            <span className={styles.sign} aria-hidden="true">
              {equal ? '' : side === 'before' ? '−' : '+'}
            </span>
            <span className={styles.hidden}>
              {equal ? '' : `${word}, `}line {cell.number}:{' '}
            </span>
            <Content cell={cell} other={other} side={side} />
          </div>
        );
      })}
    </div>
  );

  const body: ReactNode[] = blocks.map((block, index) => {
    const key = String(index);
    const rows = block.rows.map((item, at) => row(item, block.equal, `${key}.${at}`));
    // The lines kept before and after a stretch folded away: none at the very start or end of the text.
    const head = index === 0 ? 0 : (context ?? 0);
    const tail = index === blocks.length - 1 ? 0 : (context ?? 0);
    const folded = block.rows.length - head - tail;
    if (!block.equal || context === null || folded < 2 || open.has(index) || !changed) {
      return <Fragment key={key}>{rows}</Fragment>;
    }
    return (
      <Fragment key={key}>
        {rows.slice(0, head)}
        <div className={styles.fold} role="row">
          <div role="cell" aria-colspan={2}>
            <button
              type="button"
              className={styles.unfold}
              onClick={() => setOpen(new Set([...open, index]))}
            >
              Show {folded} unchanged lines
            </button>
          </div>
        </div>
        {rows.slice(block.rows.length - tail)}
      </Fragment>
    );
  });

  return (
    <div
      className={[styles.root, layout === 'stacked' ? styles.stacked : undefined, className]
        .filter(Boolean)
        .join(' ')}
    >
      {!changed && <p className={styles.same}>The two texts are the same.</p>}
      <div className={styles.table} role="table" aria-label={`${beforeLabel} and ${afterLabel}`}>
        <div className={styles.head} role="row">
          <div role="columnheader" data-side="before">
            <span className={styles.sign} aria-hidden="true">
              −
            </span>
            {beforeLabel}
          </div>
          <div role="columnheader" data-side="after">
            <span className={styles.sign} aria-hidden="true">
              +
            </span>
            {afterLabel}
          </div>
        </div>
        {body}
      </div>
    </div>
  );
}
