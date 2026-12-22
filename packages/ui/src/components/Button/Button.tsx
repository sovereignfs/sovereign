import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { buttonClass } from './variants';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** What is in it is one icon: it is drawn square. Give it an `aria-label`. */
  iconOnly?: boolean;
  /** Shows a spinner and disables the button while an async action is pending. */
  loading?: boolean;
  children: ReactNode;
}

/**
 * Button — the primitive interactive control. Presentational and RSC-safe: it
 * holds no state and simply forwards props to the underlying `<button>`, so it
 * renders in both Server and Client Components.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  iconOnly = false,
  type = 'button',
  loading = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={buttonClass({ variant, size, iconOnly }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && (
        // aria-hidden: the button's own accessible name (its visible children,
        // unchanged below) plus aria-busy already communicate the pending
        // state — an unhidden Spinner-style status region would double-narrate it.
        <span
          className="ui:inline-block ui:size-4 ui:shrink-0 ui:rounded-full ui:border-2 ui:border-current ui:border-t-transparent ui:opacity-70 ui:animate-spin"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
