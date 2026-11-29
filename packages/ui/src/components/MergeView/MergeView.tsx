'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  mergeText,
  resolveMerge,
  type MergeChoice,
  type MergePart,
  type MergeResolution,
} from '../../text/merge';
import { joinLines, type TextLine } from '../../text/lines';
import { SourceEditor, type SourceEditorLanguage } from '../SourceEditor/SourceEditor';
import styles from './MergeView.module.css';

export interface MergeResult extends MergeResolution {
  /** The choice made for each conflict, in their order; to give back as `defaultChoices`. */
  readonly choices: readonly (MergeChoice | undefined)[];
}

/**
 * What the three texts are called, written as they read in a sentence (`your draft`, `the branch`): the view capitalises one
 * where it heads a column.
 */
export interface MergeViewLabels {
  /** The side of the person resolving. Default `yours`. */
  ours?: string;
  /** The other side. Default `theirs`. */
  theirs?: string;
  /** The text both began from. Default `before both changes`. */
  base?: string;
}

export interface MergeViewProps {
  /** The text both changes began from. */
  base: string;
  ours: string;
  theirs: string;
  labels?: MergeViewLabels;
  /** Choices already made, as a result gave them. */
  defaultChoices?: readonly (MergeChoice | undefined)[];
  /**
   * The merged text, or `null` while a conflict is open, and the count still open: at first, and after each choice. Nothing is
   * saved by the view; refusing to save with conflicts open is the app's.
   */
  onResult?: (result: MergeResult) => void;
  /** For the colours of a conflict edited by hand. Default `markdown`. */
  language?: SourceEditorLanguage;
  /** How many unchanged lines are shown around a change; the rest are folded away. `null` shows every line. Default 3. */
  context?: number | null;
  className?: string;
}

const CHOICES = ['ours', 'theirs', 'both', 'edit'] as const;

function Lines({ lines, empty }: { lines: readonly TextLine[]; empty: string }) {
  if (lines.length === 0) return <p className={styles.empty}>{empty}</p>;
  return <pre className={styles.lines}>{lines.map((line) => line.text).join('\n')}</pre>;
}

/** A stretch nobody changed, its middle folded away. */
function Unchanged({
  lines,
  context,
  first,
  last,
}: {
  lines: readonly TextLine[];
  context: number | null;
  first: boolean;
  last: boolean;
}) {
  const [open, setOpen] = useState(false);
  const head = first ? 0 : (context ?? 0);
  const tail = last ? 0 : (context ?? 0);
  const folded = lines.length - head - tail;
  if (open || context === null || folded < 2) return <Lines lines={lines} empty="" />;
  return (
    <>
      {head > 0 && <Lines lines={lines.slice(0, head)} empty="" />}
      <button type="button" className={styles.unfold} onClick={() => setOpen(true)}>
        Show {folded} unchanged lines
      </button>
      {tail > 0 && <Lines lines={lines.slice(lines.length - tail)} empty="" />}
    </>
  );
}

/** What a typed resolution starts from: the choice already made, else the person's own side. */
function startOf(part: MergePart, choice: MergeChoice | undefined): string {
  if (typeof choice === 'object') return choice.text;
  if (choice === 'theirs') return joinLines(part.theirs);
  if (choice === 'both') {
    return resolveMerge({ parts: [part], conflicts: 1 }, ['both']).text ?? '';
  }
  return joinLines(part.ours);
}

/**
 * MergeView — a three-way merge of text for a person to resolve. Changes only one side made are applied and marked; each conflict
 * shows both sides, and the text they began from, and waits for a choice: one side, both, or a text typed. Nothing is chosen for
 * them. The app is given the merged text once no conflict is open.
 */
export function MergeView({
  base,
  ours,
  theirs,
  labels,
  defaultChoices,
  onResult,
  language = 'markdown',
  context = 3,
  className,
}: MergeViewProps) {
  const names = { ours: 'yours', theirs: 'theirs', base: 'before both changes', ...labels };
  const merge = useMemo(() => mergeText(base, ours, theirs), [base, ours, theirs]);
  const [made, setMade] = useState(() => ({ merge, choices: [...(defaultChoices ?? [])] }));
  // Other texts are another merge: choices made for this one mean nothing for it.
  const choices = made.merge === merge ? made.choices : [];
  if (made.merge !== merge) setMade({ merge, choices: [] });
  const resolution = useMemo(() => resolveMerge(merge, choices), [merge, choices]);
  const id = useId();

  const report = useRef(onResult);
  useEffect(() => {
    report.current = onResult;
  });
  useEffect(() => {
    if (made.merge !== merge) return;
    report.current?.({ ...resolveMerge(merge, made.choices), choices: made.choices });
  }, [merge, made]);

  const choose = (conflict: number, choice: MergeChoice) => {
    const next = Array.from({ length: merge.conflicts }, (_, i) => choices[i]);
    next[conflict] = choice;
    setMade({ merge, choices: next });
  };

  const { open } = resolution;
  let conflict = 0;
  return (
    <div className={[styles.root, className].filter(Boolean).join(' ')}>
      <p className={styles.status} role="status" data-open={open > 0 || undefined}>
        {merge.conflicts === 0
          ? 'No conflicts: both changes are put together.'
          : open === 0
            ? 'All conflicts are resolved.'
            : `${open} of ${merge.conflicts} ${merge.conflicts === 1 ? 'conflict' : 'conflicts'} to resolve.`}
      </p>
      {merge.parts.map((part, index) => {
        if (part.kind === 'same') {
          return (
            <div key={index} className={styles.same}>
              <Unchanged
                lines={part.base}
                context={context}
                first={index === 0}
                last={index === merge.parts.length - 1}
              />
            </div>
          );
        }
        if (part.kind !== 'conflict') {
          const from =
            part.kind === 'ours'
              ? `Changed in ${names.ours}`
              : part.kind === 'theirs'
                ? `Changed in ${names.theirs}`
                : 'Changed alike in both';
          const lines = part.kind === 'theirs' ? part.theirs : part.ours;
          return (
            <div
              key={index}
              role="group"
              className={styles.applied}
              data-kind={part.kind}
              aria-label={from}
            >
              <p className={styles.label}>{from}</p>
              <Lines lines={lines} empty="Lines removed." />
            </div>
          );
        }
        const at = conflict++;
        const choice = choices[at];
        const chosen = typeof choice === 'object' ? 'edit' : choice;
        const titles = {
          ours: `Keep ${names.ours}`,
          theirs: `Keep ${names.theirs}`,
          both: 'Keep both',
          edit: 'Write it',
        };
        return (
          <fieldset
            key={index}
            className={styles.conflict}
            data-open={choice === undefined || undefined}
          >
            <legend className={styles.legend}>
              Conflict {at + 1} of {merge.conflicts}
            </legend>
            <div className={styles.sides}>
              {(['ours', 'theirs'] as const).map((side) => (
                <div
                  key={side}
                  className={styles.side}
                  data-chosen={chosen === side || chosen === 'both' || undefined}
                >
                  <p className={styles.label}>{names[side]}</p>
                  <Lines lines={part[side]} empty="Lines removed." />
                </div>
              ))}
            </div>
            <details className={styles.base}>
              <summary>{names.base}</summary>
              <Lines lines={part.base} empty="Nothing was here." />
            </details>
            <div className={styles.choices}>
              {CHOICES.map((value) => (
                <label key={value} className={styles.choice}>
                  <input
                    type="radio"
                    name={`${id}-${at}`}
                    value={value}
                    checked={chosen === value}
                    onChange={() =>
                      choose(at, value === 'edit' ? { text: startOf(part, choice) } : value)
                    }
                  />
                  {titles[value]}
                </label>
              ))}
            </div>
            {typeof choice === 'object' && (
              <SourceEditor
                aria-label={`Text for conflict ${at + 1}`}
                language={language}
                rows={Math.min(12, Math.max(3, part.ours.length + part.theirs.length))}
                value={choice.text}
                onChange={(text) => choose(at, { text })}
              />
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
