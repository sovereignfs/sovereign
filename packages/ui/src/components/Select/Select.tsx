import type { SelectHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { fieldBase, fieldBox, fieldTouchText } from '../../lib/field';

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  /** 'md' (default) — standard form field height. 'sm' — compact for table cells and inline controls. */
  size?: 'sm' | 'md';
};

/**
 * Select — styled wrapper around the native `<select>`. Inherits the same
 * height, border, radius, and focus ring as `Input` for visual consistency.
 * Uses the native picker on mobile — no custom dropdown, maximum a11y coverage.
 *
 * From shadcn/ui's `native-select`. RSC-safe: presentational, no hooks, forwards all native select props.
 *
 * `className` sizes the outer box (the wrapper), not the `<select>` itself —
 * the chevron is absolutely positioned against the wrapper, so a className
 * that constrains only the `<select>` (e.g. `max-width`) shrinks the select
 * while the wrapper (and thus the chevron) stays full width, leaving the
 * chevron stranded past the visible box.
 */
export function Select({ className, size = 'md', children, ...rest }: SelectProps) {
  return (
    <div
      data-slot="select"
      data-size={size}
      className={cn('ui:relative ui:block ui:w-full', className)}
    >
      <select
        className={cn(
          fieldBase,
          fieldBox,
          'ui:appearance-none ui:cursor-pointer ui:py-1',
          size === 'sm'
            ? // For tables on a desktop, so its text stays small under a finger too.
              'ui:h-control-sm ui:pl-2 ui:pr-6 ui:rounded-sm ui:leading-[1.4]'
            : cn(fieldTouchText, 'ui:h-control-md ui:pl-3 ui:pr-8 ui:rounded-md ui:leading-[1.5]'),
        )}
        {...rest}
      >
        {children}
      </select>
      <svg
        className={cn(
          'ui:pointer-events-none ui:absolute ui:top-1/2 ui:[transform:translateY(-50%)] ui:text-muted-foreground',
          size === 'sm' ? 'ui:right-2' : 'ui:right-3',
        )}
        aria-hidden="true"
        width={size === 'sm' ? 10 : 12}
        height={size === 'sm' ? 10 : 12}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </div>
  );
}
