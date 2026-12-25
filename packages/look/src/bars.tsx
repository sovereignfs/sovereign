import type { ReactNode } from 'react';

/** Bars. The numbers always stand beside them as text, so that a bar is only a picture of them. */

const percent = (part: number, whole: number) =>
  `${String(whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0)}%`;

/** How much of something is used. What is over stands at the end, in the colour that means it. */
export function Meter({ used, of }: { used: number; of: number }) {
  const over = Math.max(0, used - of);
  return (
    <span className="k-meter" aria-hidden="true">
      <span style={{ width: over > 0 ? percent(of, used) : percent(used, of) }} />
      {over > 0 ? <span data-over style={{ width: percent(over, used) }} /> : null}
    </span>
  );
}

/** What a whole is made of, with what each part is under it. */
export function Shares({
  label,
  parts,
}: {
  label: string;
  parts: readonly {
    readonly key: string;
    readonly name: string;
    readonly amount: number;
    readonly text: string;
  }[];
}) {
  return (
    <div className="k-shares">
      <div aria-hidden="true">
        {parts.map(({ key, amount }, i) =>
          amount > 0 ? <span key={key} data-shade={i} style={{ flexGrow: amount }} /> : null,
        )}
      </div>
      <ul aria-label={label}>
        {parts.map(({ key, name, text }, i) => (
          <li key={key}>
            <span className="k-shade" data-shade={i} aria-hidden="true" />
            <span>{name}</span> <strong>{text}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface Column {
  readonly key: string;
  readonly name: string;
  readonly amount: number;
  readonly text: string;
  /** What it was measured against, where there was something. */
  readonly limit?: number | undefined;
  /** Said to somebody who does not see where the line is. */
  readonly note?: ReactNode;
}
/** An amount for each of some months, and the line it was meant to stay under. */
export function Columns({ label, columns }: { label: string; columns: readonly Column[] }) {
  const most = Math.max(1, ...columns.flatMap(({ amount, limit }) => [amount, limit ?? 0]));
  return (
    <ol className="k-columns" aria-label={label}>
      {columns.map(({ key, name, amount, text, limit, note }) => (
        <li key={key}>
          <span className="k-column" aria-hidden="true">
            <span
              data-over={(limit !== undefined && amount > limit) || undefined}
              style={{ height: percent(amount, most) }}
            >
              {limit !== undefined && amount > limit ? (
                <span style={{ height: percent(limit, amount) }} />
              ) : null}
            </span>
            {limit === undefined ? null : <i style={{ bottom: percent(limit, most) }} />}
          </span>
          <strong>{text}</strong>
          <span>{name}</span>
          {note ? <span className="k-hidden">{note}</span> : null}
        </li>
      ))}
    </ol>
  );
}

export interface Fall {
  readonly key: string;
  readonly name: string;
  readonly text: string;
  readonly about?: string;
  /** What is added here, or taken off. */
  readonly by?: number;
  /** What it has come to here. */
  readonly is?: number;
}
/** From one amount to another, one step after the other: each begins where the one before it ended. */
export function Falls({ label, falls }: { label: string; falls: readonly Fall[] }) {
  let at = 0;
  const bars = falls.map(({ by, is }) => {
    const [from, to] = is === undefined ? [at, at + (by ?? 0)] : [0, is];
    at = to;
    return { from: Math.min(from, to), to: Math.max(from, to) };
  });
  const low = Math.min(0, ...bars.map(({ from }) => from));
  const whole = Math.max(0, ...bars.map(({ to }) => to)) - low;
  return (
    <ul className="k-falls" aria-label={label}>
      {falls.map(({ key, name, text, about, is }, i) => {
        const { from = 0, to = 0 } = bars[i] ?? {};
        return (
          <li key={key} data-is={is === undefined ? undefined : true}>
            <span>
              {name}
              {about ? <small>{about}</small> : null}
            </span>
            <span className="k-fall" aria-hidden="true">
              <span
                data-over={(is !== undefined && is < 0) || undefined}
                style={{ left: percent(from - low, whole), width: percent(to - from, whole) }}
              />
            </span>
            <strong>{text}</strong>
          </li>
        );
      })}
    </ul>
  );
}

export interface Bar {
  readonly from: number;
  readonly to: number;
  /** Which of the kinds of bars it is. */
  readonly shade: 'strong' | 'half' | 'light';
}
export interface Group {
  readonly key: string;
  readonly name: string;
  readonly bars: readonly Bar[];
  /** What it was meant to reach. */
  readonly line?: number;
  /** Over the bars, where there is room. */
  readonly text?: string;
  /** Says the bars to somebody who does not see them. Without it a table on the page has to. */
  readonly note?: string;
}
/** Some bars for each of some months, up and down from zero. */
export function Groups({
  label,
  legend,
  groups,
}: {
  label: string;
  legend: readonly { readonly shade: Bar['shade'] | 'line'; readonly name: string }[];
  groups: readonly Group[];
}) {
  const all = groups.flatMap(({ bars, line }) => [
    ...bars.flatMap(({ from, to }) => [from, to]),
    line ?? 0,
  ]);
  const low = Math.min(0, ...all);
  const whole = Math.max(1, Math.max(0, ...all) - low);
  const isSaid = groups.some(({ note }) => note);
  return (
    <figure className="k-groups" aria-hidden={isSaid ? undefined : true}>
      <figcaption>
        {legend.map(({ shade, name }) => (
          <span key={shade}>
            <i data-shade={shade} aria-hidden="true" />
            {name}
          </span>
        ))}
      </figcaption>
      <ol aria-label={label}>
        {groups.map(({ key, name, bars, line, text, note }) => {
          const top = Math.max(0, line ?? 0, ...bars.flatMap(({ from, to }) => [from, to]));
          return (
            <li key={key}>
              <span className="k-group" aria-hidden="true">
                <span className="k-group-zero" style={{ bottom: percent(-low, whole) }} />
                {bars.map(({ from, to, shade }, i) =>
                  // Nothing is no line either: it would look like another plan.
                  from === to ? null : (
                    <span
                      key={i}
                      className="k-group-bar"
                      data-shade={shade}
                      data-below={Math.min(from, to) < 0 || undefined}
                      style={{
                        left: `${String((i / bars.length) * 100)}%`,
                        width: `${String(100 / bars.length)}%`,
                        bottom: percent(Math.min(from, to) - low, whole),
                        height: percent(Math.abs(to - from), whole),
                      }}
                    />
                  ),
                )}
                {line === undefined ? null : <i style={{ bottom: percent(line - low, whole) }} />}
                {text ? <b style={{ bottom: percent(top - low, whole) }}>{text}</b> : null}
              </span>
              <span aria-hidden="true">{name}</span>
              {note ? <span className="k-hidden">{note}</span> : null}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
