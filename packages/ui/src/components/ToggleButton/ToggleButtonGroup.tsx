'use client';

import { type KeyboardEvent, type ReactNode, useState } from 'react';
import { indexAfterKey } from '../../lib/arrows';
import { cn } from '../../lib/cn';
import { buttonClass } from '../Button/variants';
import { pressedLook } from './ToggleButton';

export interface ToggleButtonOption<T extends string = string> {
  value: T;
  /** Its name, and what it shows unless there is an `icon`. */
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface ToggleButtonGroupProps<T extends string = string> {
  /** The ones that are on, in any order. */
  value: readonly T[];
  /** Called with the ones that are on, in the order of `options`. */
  onChange: (value: T[]) => void;
  options: readonly ToggleButtonOption<T>[];
  size?: 'sm' | 'md' | 'lg';
  'aria-label': string;
  className?: string;
}

/**
 * ToggleButtonGroup — a few choices of which any number may be on, such as the days of the week a task repeats on. For exactly one, use
 * `SegmentedControl`. From shadcn/ui's `toggle-group`.
 *
 * It is one stop for Tab: the arrow keys, Home and End go between the buttons, and Enter or Space turns one on or off.
 */
export function ToggleButtonGroup<T extends string = string>({
  value,
  onChange,
  options,
  size = 'md',
  'aria-label': ariaLabel,
  className,
}: ToggleButtonGroupProps<T>) {
  const [last, setLast] = useState<T | null>(null);
  const usable = options.filter((option) => !option.disabled);
  const stop = usable.find((option) => option.value === last) ?? usable[0];

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, at: T) => {
    const index = usable.findIndex((option) => option.value === at);
    const next = indexAfterKey(event, index, usable.length);
    if (next === undefined) return;
    event.preventDefault();
    const buttons =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        ':scope > button:enabled',
      );
    buttons?.[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-slot="toggle-button-group"
      className={cn('ui:flex ui:flex-wrap ui:gap-1', className)}
    >
      {options.map((option) => {
        const on = value.includes(option.value);
        const iconOnly = option.icon !== undefined;
        return (
          <button
            key={option.value}
            type="button"
            data-size={size}
            disabled={option.disabled}
            aria-pressed={on}
            aria-label={iconOnly ? option.label : undefined}
            tabIndex={option === stop ? 0 : -1}
            className={buttonClass({ variant: 'secondary', size, iconOnly }, pressedLook)}
            onFocus={() => setLast(option.value)}
            onKeyDown={(event) => onKeyDown(event, option.value)}
            onClick={() =>
              onChange(
                options
                  .map((each) => each.value)
                  .filter((each) => (each === option.value ? !on : value.includes(each))),
              )
            }
          >
            {option.icon ?? option.label}
          </button>
        );
      })}
    </div>
  );
}
