/** One mark for each thing, and how much of a thing is left. Pictures of what is also said as text, since the light ones are faint. */

export interface MarkGroup {
  readonly key: string;
  /** How many things there are. */
  readonly of: number;
  /** How many of them are here, or in the basket. */
  readonly done: number;
}

const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/** With more than these, the gaps get narrow, so that there is a mark for each thing on the smallest phone too. */
const MANY = 40;

/**
 * One mark for each thing: solid is here, or in the basket. A wider gap is a new aisle. **`label` says the same in words,** and the page has the numbers as text
 * as well.
 */
export function Marks({
  label,
  groups,
  size = 'middle',
}: {
  label: string;
  groups: readonly MarkGroup[];
  size?: 'small' | 'middle' | 'large';
}) {
  const shown = groups.filter((group) => whole(group.of) > 0);
  const all = shown.reduce((sum, group) => sum + whole(group.of), 0);
  return (
    <div
      className="k-marks"
      role="img"
      aria-label={label}
      data-size={size}
      data-many={all > MANY || undefined}
    >
      {shown.map(({ key, of, done }) => (
        <span key={key} style={{ flexGrow: whole(of) }}>
          {Array.from({ length: whole(of) }, (_, i) => (
            <i key={i} data-done={i < whole(done) || undefined} />
          ))}
        </span>
      ))}
    </div>
  );
}

/** How much is left. Four steps and no share in between: it is a guess, or an answer as rough as one. */
export type LevelStep = 'plenty' | 'some' | 'low' | 'out';

/**
 * How much of a thing is left, with the word for it: a bar alone would say "out" with a colour only. It is all text and pictures, so that an app can put it into
 * a button or a link.
 */
export function Level({
  level,
  word,
  name,
  about,
  size = 'middle',
}: {
  level: LevelStep;
  /** Plenty, some, low or out, in the person's language. */
  word: string;
  /** What it is that is left. Without it the word stands in its place, for a choice between the four. */
  name?: string;
  about?: string;
  size?: 'middle' | 'large';
}) {
  return (
    <span className="k-level" data-level={level} data-size={size}>
      <span>
        <span className="k-level-name">
          {name ?? word}
          {about && name !== undefined ? <small> {about}</small> : null}
        </span>{' '}
        {name === undefined ? about ? <small>{about}</small> : null : <strong>{word}</strong>}
      </span>
      <span className="k-level-bar" aria-hidden="true">
        <span />
      </span>
    </span>
  );
}
