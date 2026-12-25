import type { ReactNode } from 'react';

export interface Point {
  /** From 0 at the left to 1 at the right. */
  readonly x: number;
  readonly y: number;
}
export interface Mark extends Point {
  readonly key: string;
  readonly text: ReactNode;
  /** Which end of the text stands at the point. */
  readonly side: 'start' | 'middle' | 'end';
  /** A dot stands at the point. */
  readonly dot?: boolean;
  /** The words stand under the point, if there is room, where a line goes up beside it. */
  readonly under?: boolean;
}

/**
 * An amount over time, that stays until something changes it: solid for what was, dotted for what will be, and a filled part under it for what is free. A chart is
 * a picture, so `label` says what is in it, and the page has the numbers in a table too.
 */
export function CashLine({
  label,
  past,
  coming,
  beside,
  band,
  free,
  marks,
  ticks,
  straight = false,
}: {
  label: string;
  past: readonly Point[];
  coming: readonly Point[];
  /** What would come otherwise, thinner. */
  beside?: readonly Point[];
  /** The part that is looked at. */
  band?: { readonly from: number; readonly to: number };
  /** Missing where nothing is free. */
  free?: { readonly from: number; readonly to: number; readonly y: number; readonly text: string };
  marks: readonly Mark[];
  ticks: readonly { readonly x: number; readonly text: string }[];
  /** For an amount that was only looked at now and then, and moved in between. */
  straight?: boolean;
}) {
  const all = [0, ...[past, coming, beside ?? []].flat().map(({ y }) => y)];
  const [low, high] = [Math.min(...all), Math.max(...all, 1)];
  // Room for the words above the highest point.
  const top = high + (high - low) * 0.18;
  const down = (y: number) => 1 - (y - low) / (top - low);
  const at = ({ x, y }: Point) => `${String(x * 1000)} ${String(down(y) * 1000)}`;
  const steps = (points: readonly Point[]) =>
    points
      .map((point, i) => {
        const before = points[i - 1];
        if (!before) return `M${at(point)}`;
        return `${straight ? '' : `L${at({ x: point.x, y: before.y })}`}L${at(point)}`;
      })
      .join('');
  const [first, now] = [past[0], past.at(-1)];
  const last = coming.at(-1);
  const zero = down(0) * 1000;
  const percent = (part: number) => `${String(part * 100)}%`;
  // Words that begin too far to one side would leave the page.
  const sideAt = (x: number, side: Mark['side']) => (x < 0.16 ? 'start' : x > 0.9 ? 'end' : side);
  return (
    <div className="k-line">
      <div className="k-line-area" role="img" aria-label={label}>
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          {band ? (
            <rect
              className="k-line-band"
              x={band.from * 1000}
              y={0}
              width={Math.max(0, band.to - band.from) * 1000}
              height={1000}
            />
          ) : null}
          {first && now ? (
            <path
              className="k-line-was"
              d={`${steps(past)}L${String(now.x * 1000)} ${String(zero)}L${String(first.x * 1000)} ${String(zero)}Z`}
            />
          ) : null}
          {free ? (
            <rect
              className="k-line-free"
              x={free.from * 1000}
              y={down(free.y) * 1000}
              width={Math.max(0, free.to - free.from) * 1000}
              height={Math.max(0, zero - down(free.y) * 1000)}
            />
          ) : null}
          <path className="k-line-zero" d={`M0 ${String(zero)}L1000 ${String(zero)}`} />
          <path className="k-line-solid" d={steps(past)} />
          {beside ? <path className="k-line-beside" d={steps(beside)} /> : null}
          <path
            className="k-line-dotted"
            d={`${steps(coming)}${last ? `L${at({ x: 1, y: last.y })}` : ''}`}
          />
        </svg>
        {now ? (
          <span
            className="k-line-now"
            aria-hidden="true"
            style={{ left: percent(now.x), top: percent(down(now.y)) }}
          />
        ) : null}
        {free ? (
          <span
            className="k-line-inside"
            aria-hidden="true"
            style={{
              left: percent(free.from),
              width: percent(Math.max(0, free.to - free.from)),
              top: percent(down(free.y)),
              height: percent(Math.max(0, zero / 1000 - down(free.y))),
            }}
          >
            {free.text}
          </span>
        ) : null}
        {marks
          .filter(({ dot }) => dot)
          .map(({ key, x, y }) => (
            <span
              key={key}
              className="k-line-now"
              aria-hidden="true"
              style={{ left: percent(x), top: percent(down(y)) }}
            />
          ))}
        {marks.map(({ key, x, y, text, side, under }) => (
          <span
            key={key}
            className="k-line-mark"
            aria-hidden="true"
            data-side={sideAt(x, side)}
            data-under={(under && down(y) < 0.85) || undefined}
            style={{ left: percent(x), top: percent(down(y)) }}
          >
            {text}
          </span>
        ))}
      </div>
      <div className="k-line-ticks" aria-hidden="true">
        {ticks.map(({ x, text }) => (
          <span key={x} data-side={sideAt(x, 'middle')} style={{ left: percent(x) }}>
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}
