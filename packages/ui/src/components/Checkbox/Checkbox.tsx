'use client';

import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { CheckboxBox } from './CheckboxBox';

export interface CheckboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'onChange'
> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Renders the label with a strike-through when checked. */
  strikeThrough?: boolean;
  disabled?: boolean;
}

/** The line through a label, drawn from left to right as the box is ticked. */
const strike = [
  "ui:after:content-[''] ui:after:absolute ui:after:left-0 ui:after:top-1/2 ui:after:w-full ui:after:h-[1.5px]",
  'ui:after:bg-muted-foreground ui:after:origin-left ui:after:transition-[transform]',
  'ui:after:duration-[var(--sv-motion-duration-base)]',
].join(' ');

/** Checkbox — a native checkbox under a drawn box, so a form, a label and a screen reader all know it. From shadcn/ui's `checkbox`. */
export function Checkbox({
  checked,
  onChange,
  label,
  strikeThrough = false,
  disabled,
  className,
  id,
  ...rest
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <span
      data-slot="checkbox"
      className={cn('ui:inline-flex ui:items-center ui:gap-2 ui:cursor-pointer', className)}
    >
      <CheckboxBox
        {...rest}
        id={inputId}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      {/* Callers pass label="" for icon-only/screen-reader-only usage (an
          aria-label on the Checkbox's own root covers accessibility in that
          case) — omitting the element entirely, rather than rendering an
          empty <label>, matters because .root's flex `gap` still applies
          between .box and a rendered-but-empty label, silently adding an
          extra --sv-space-2 of invisible space after the checkbox that
          every icon-only consumer was unknowingly stacking on top of their
          own layout's spacing. */}
      {label && (
        <label
          htmlFor={inputId}
          data-struck={(strikeThrough && checked) || undefined}
          data-disabled={disabled || undefined}
          className={cn(
            'ui:relative ui:text-sm ui:select-none ui:transition-[color]',
            disabled ? 'ui:opacity-50 ui:cursor-not-allowed' : 'ui:cursor-pointer',
            strikeThrough && checked ? 'ui:text-muted-foreground' : 'ui:text-foreground',
            strikeThrough && strike,
            strikeThrough &&
              (checked ? 'ui:after:[transform:scaleX(1)]' : 'ui:after:[transform:scaleX(0)]'),
          )}
        >
          {label}
        </label>
      )}
    </span>
  );
}
