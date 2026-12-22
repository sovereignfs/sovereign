import type { LabelHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  disabled?: boolean;
}

/**
 * Label — standalone accessible form label, independent of `FormField`.
 * Use `FormField` when a control needs hint/error text too; use `Label`
 * directly for a bare label (e.g. next to a `Checkbox` group heading).
 */
export function Label({ disabled, className, children, ...rest }: LabelProps) {
  return (
    <label
      data-slot="label"
      data-disabled={disabled || undefined}
      className={cn(
        'ui:text-sm ui:font-medium ui:text-foreground',
        disabled ? 'ui:opacity-50 ui:cursor-not-allowed' : 'ui:cursor-default',
        className,
      )}
      {...rest}
    >
      {children}
    </label>
  );
}
