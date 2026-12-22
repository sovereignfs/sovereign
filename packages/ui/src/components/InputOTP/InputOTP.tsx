'use client';

import { type ClipboardEvent, type KeyboardEvent, useRef } from 'react';
import { cn } from '../../lib/cn';

export interface InputOTPProps {
  /** The digits typed so far, at most `length` of them. */
  value: string;
  onChange: (value: string) => void;
  /** Called with the code when its last digit is in, to send it without a button. */
  onComplete?: ((value: string) => void) | undefined;
  length?: number | undefined;
  /** `lg` is as wide as what it is in: for a page that asks for nothing else. */
  size?: 'md' | 'lg';
  disabled?: boolean | undefined;
  required?: boolean | undefined;
  /** Goes to the first box, so that a `FormField`'s label leads there. */
  id?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: boolean | undefined;
  className?: string | undefined;
}

/**
 * InputOTP — a one-time code of digits, with a box for each. Typing goes on to the next box, Backspace to the one before, the arrow keys
 * between them, and a code that is pasted or filled in by the phone fills them all. Looks as shadcn/ui's `input-otp`.
 *
 * For a code with letters in it, such as a backup code, use `Input`.
 */
export function InputOTP({
  value,
  onChange,
  onComplete,
  length = 6,
  size = 'md',
  disabled,
  required,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  className,
}: InputOTPProps) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, at) => value[at] ?? '');

  const put = (next: string) => {
    onChange(next);
    if (next.length === length && next !== value) onComplete?.(next);
  };

  const putWhole = (code: string) => {
    put(code.slice(0, length));
    boxes.current[Math.min(code.length, length - 1)]?.focus();
  };

  const onType = (index: number, typed: string) => {
    const found = typed.replace(/\D/g, '');
    // The box's own digit and one more is typing. More is a code that was filled in.
    if (found.length > 2) {
      putWhole(found);
      return;
    }
    const digit = found.slice(-1);
    put(digits.map((was, at) => (at === index ? digit : was)).join(''));
    if (digit) boxes.current[index + 1]?.focus();
  };

  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !digits[index]) {
      boxes.current[index - 1]?.focus();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      boxes.current[index + (event.key === 'ArrowLeft' ? -1 : 1)]?.focus();
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    putWhole(pasted);
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? (labelledBy ? undefined : 'Code')}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-slot="input-otp"
      className={cn(size === 'lg' ? 'ui:flex ui:w-full' : 'ui:inline-flex', className)}
    >
      {digits.map((digit, at) => (
        <input
          // The boxes never change places, so their position is their identity.
          key={at}
          ref={(element) => {
            boxes.current[at] = element;
          }}
          id={at === 0 ? id : undefined}
          type="text"
          inputMode="numeric"
          value={digit}
          autoComplete={at === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${at + 1}`}
          aria-invalid={invalid}
          disabled={disabled}
          required={required}
          className={cn(
            'ui:relative ui:min-w-0 ui:border ui:border-input ui:bg-background ui:p-0 ui:text-center ui:font-sans ui:tabular-nums ui:text-foreground',
            'ui:rounded-none ui:not-first:-ml-px ui:first:rounded-l-md ui:last:rounded-r-md ui:caret-transparent',
            'ui:transition-[border-color,box-shadow] ui:focus-visible:z-1 ui:focus-visible:border-primary ui:focus-visible:outline-none ui:focus-visible:[box-shadow:0_0_0_2px_var(--sv-color-focus-ring)]',
            'ui:aria-invalid:border-destructive ui:disabled:cursor-not-allowed ui:disabled:opacity-50',
            size === 'lg'
              ? 'ui:h-13 ui:flex-1 ui:text-xl ui:font-semibold'
              : 'ui:size-control-lg ui:text-base ui:font-medium',
          )}
          // A full box is selected, so that the next digit replaces the one in it.
          onFocus={(event) => event.target.select()}
          onChange={(event) => onType(at, event.target.value)}
          onKeyDown={(event) => onKeyDown(at, event)}
          onPaste={onPaste}
        />
      ))}
    </div>
  );
}
