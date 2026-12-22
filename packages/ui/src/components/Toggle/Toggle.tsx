'use client';

import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

export interface ToggleProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'aria-label'
> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  'aria-label': string;
}

/**
 * Toggle — 38×22px binary switch for settings rows. From shadcn/ui's `switch`.
 *
 * Renders as `<button role="switch">` rather than a hidden `<input type="checkbox">`
 * to avoid iOS VoiceOver focus quirks on visually styled checkboxes. The `aria-label`
 * prop is required because the control has no visible text label of its own.
 */
export function Toggle({ checked, onChange, disabled, className, ...rest }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-slot="switch"
      className={cn(
        'ui:relative ui:inline-flex ui:shrink-0 ui:items-center ui:w-[38px] ui:h-[22px] ui:rounded-full ui:cursor-pointer',
        'ui:transition-[background-color]',
        'ui:focus-visible:outline-2 ui:focus-visible:outline-offset-2 ui:focus-visible:outline-ring',
        'ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
        checked ? 'ui:bg-primary' : 'ui:bg-input',
        className,
      )}
      onClick={() => onChange(!checked)}
      {...rest}
    >
      <span
        className={cn(
          'ui:absolute ui:left-0.5 ui:size-[18px] ui:rounded-full ui:transition-[transform]',
          'ui:[box-shadow:var(--sv-shadow-control)]',
          // On the accent, as a button's text is: the accent is light in the dark theme.
          checked
            ? 'ui:bg-primary-foreground ui:[transform:translateX(16px)]'
            : 'ui:bg-[var(--sv-white)] ui:[transform:translateX(0)]',
        )}
      />
    </button>
  );
}
