'use client';

import type { ReactNode } from 'react';
import { Icon } from './Icon.js';

/**
 * Ticks. Each is the device's own checkbox under a round picture of it, so the keyboard and a screen reader know what it is. **None has a `name`,** so a form
 * that a browser sends by itself says nothing of what was ticked.
 */

const Round = ({ checked, onChange, label }: TickState & { label?: string }) => (
  <>
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
    <span className="k-round" aria-hidden="true">
      <Icon name="check" />
    </span>
  </>
);

interface TickState {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

/** A round tick alone, for a row in which something else can be pressed too. */
export const Tick = ({ label, ...state }: { label: string } & TickState) => (
  <span className="k-tick">
    <Round label={label} {...state} />
  </span>
);

/**
 * A thing to tick off, the whole row of it: `large` in the shop, for a thumb and at arm's length, `middle` where the full list is read. What is ticked steps
 * back. Its name, note and amount are what a screen reader says.
 */
export const TickRow = ({
  name,
  note,
  amount,
  size = 'large',
  ...state
}: {
  name: string;
  note?: ReactNode;
  amount?: ReactNode;
  size?: 'middle' | 'large';
} & TickState) => (
  <label className="k-tick-row" data-size={size}>
    <Round {...state} />
    <span>
      <span className="k-tick-name">{name}</span> {note ? <small>{note}</small> : null}
    </span>{' '}
    {amount ? <span className="k-tick-amount">{amount}</span> : null}
  </label>
);
