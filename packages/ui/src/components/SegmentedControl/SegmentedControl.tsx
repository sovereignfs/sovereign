'use client';

import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';

export interface SegmentedOption<T extends string = string> {
  label: string;
  value: T;
}

export interface SegmentedControlProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  size?: 'sm' | 'md';
  'aria-label': string;
}

/** Which option a key goes to, or `undefined` when the key is not one of a radio group's. */
function optionAfter(key: string, index: number, count: number): number | undefined {
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
}

/**
 * SegmentedControl — 2–3 option picker for inline use in table rows and dialogs
 * (e.g. User / Admin / Owner role switcher). Looks as shadcn/ui's `tabs` do.
 *
 * Renders as `<div role="radiogroup">` with `<button role="radio">` children, and
 * answers the keyboard as native radios do: Tab reaches the chosen option, and the
 * arrow keys, Home and End choose another.
 */
export function SegmentedControl<T extends string = string>({
  value,
  onChange,
  options,
  size = 'md',
  'aria-label': ariaLabel,
}: SegmentedControlProps<T>) {
  const chosen = options.findIndex((option) => option.value === value);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = optionAfter(event.key, index, options.length);
    const option = next === undefined ? undefined : options[next];
    if (next === undefined || !option) return;
    event.preventDefault();
    const segment = event.currentTarget.parentElement?.children[next];
    if (segment instanceof HTMLElement) segment.focus();
    if (option.value !== value) onChange(option.value);
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-slot="segmented-control"
      data-size={size}
      className={cn(
        'ui:inline-flex ui:gap-0.5 ui:p-0.5 ui:border ui:border-border ui:rounded-md ui:bg-muted',
        // As high as the button or the field beside it.
        size === 'sm' ? 'ui:h-control-sm' : 'ui:h-control-md',
      )}
    >
      {options.map((opt, index) => {
        const active = index === chosen;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (chosen === -1 && index === 0) ? 0 : -1}
            className={cn(
              'ui:rounded-[calc(var(--sv-radius-md)-3px)] ui:font-sans ui:font-medium',
              'ui:whitespace-nowrap ui:cursor-pointer ui:transition-[background-color,color,box-shadow]',
              'ui:focus-visible:outline-2 ui:focus-visible:outline-offset-1 ui:focus-visible:outline-ring',
              size === 'sm'
                ? 'ui:px-2 ui:text-caption ui:leading-none'
                : 'ui:px-3 ui:text-sm ui:leading-none',
              active
                ? 'ui:bg-background ui:text-foreground ui:[box-shadow:var(--sv-shadow-card)]'
                : 'ui:text-muted-foreground ui:hover:text-foreground',
            )}
            onClick={() => onChange(opt.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
