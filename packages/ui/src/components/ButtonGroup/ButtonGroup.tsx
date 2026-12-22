import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ButtonGroupProps {
  /** Adjacent Button elements. */
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
}

/**
 * ButtonGroup — visually joins adjacent `Button`s into one control (shared
 * border, connected corners). It draws on its children as they are, so it works
 * with plain `Button` and `ButtonLink`. From shadcn/ui's `button-group`.
 */
export function ButtonGroup({ children, className, 'aria-label': ariaLabel }: ButtonGroupProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-slot="button-group"
      className={cn(
        'ui:inline-flex ui:*:rounded-none ui:[&>:not(:first-child)]:-ml-px',
        'ui:[&>:first-child]:rounded-l-md ui:[&>:last-child]:rounded-r-md',
        // Above its neighbours' borders, which would cut the outline.
        'ui:*:focus-visible:relative ui:*:focus-visible:z-1',
        className,
      )}
    >
      {children}
    </div>
  );
}
