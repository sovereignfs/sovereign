import type { InputHTMLAttributes, Ref } from 'react';
import { cn } from '../../lib/cn';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** React 19 ref-as-prop — no `forwardRef` needed. Not part of
   *  `InputHTMLAttributes` (refs aren't a DOM attribute), so it's added
   *  explicitly here; left out of the destructure below so it flows through
   *  `...rest` straight onto the underlying `<input>`. */
  ref?: Ref<HTMLInputElement>;
};

/**
 * How a field is drawn. Under a finger its text is 16px: iOS Safari zooms the page into any field with smaller text, and the page may be
 * zoomed by hand, so the size is the one way to stop it.
 */
const fieldClass = [
  'ui:block ui:w-full ui:min-w-0 ui:h-control-md ui:px-3 ui:py-1 ui:border ui:border-input ui:rounded-md',
  'ui:bg-background ui:font-sans ui:text-sm ui:pointer-coarse:text-base ui:leading-[1.5] ui:text-foreground',
  'ui:placeholder:text-muted-foreground ui:placeholder:opacity-100 ui:transition-[border-color,box-shadow]',
  'ui:read-only:bg-muted ui:read-only:text-muted-foreground ui:read-only:border-border ui:read-only:cursor-default',
  'ui:aria-invalid:border-destructive',
  'ui:focus-visible:outline-none ui:focus-visible:border-primary',
  'ui:focus-visible:[box-shadow:0_0_0_2px_var(--sv-color-focus-ring)]',
  'ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
].join(' ');

/**
 * Input — the primitive text field. Presentational and RSC-safe: it forwards
 * all native input props to the underlying `<input>`. From shadcn/ui's `input`.
 */
export function Input({ type = 'text', className, ...rest }: InputProps) {
  return <input type={type} data-slot="input" className={cn(fieldClass, className)} {...rest} />;
}
