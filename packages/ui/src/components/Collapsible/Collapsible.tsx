'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';
import { Icon } from '../Icon/Icon';

export interface CollapsibleProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}

/**
 * Collapsible — a line that shows and hides what is under it. `Accordion` is several.
 *
 * What is hidden stays in the page, so that a form in it keeps what was typed, and is `inert`: neither Tab nor a screen reader finds it. Base
 * UI's measures the height in script to move it; a grid row that goes from none to its own needs none. Looks as shadcn/ui's.
 */
export function Collapsible({
  open,
  onOpenChange,
  trigger,
  children,
  id,
  className,
}: CollapsibleProps) {
  const generatedId = useId();
  const contentId = `${id ?? generatedId}-content`;

  return (
    <div data-slot="collapsible" className={cn('ui:border-b ui:border-border', className)}>
      <button
        type="button"
        className={cn(
          focusRing,
          'ui:flex ui:min-h-control-lg ui:w-full ui:cursor-pointer ui:items-center ui:justify-between ui:gap-2 ui:rounded-sm ui:border-0',
          'ui:bg-transparent ui:px-0 ui:py-2 ui:text-start ui:font-sans ui:text-sm ui:font-medium ui:text-foreground ui:hover:underline',
        )}
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => onOpenChange(!open)}
      >
        <span className="ui:min-w-0">{trigger}</span>
        <Icon
          name="chevron-down"
          size="sm"
          aria-hidden
          className={cn(
            'ui:shrink-0 ui:text-muted-foreground ui:transition-transform ui:duration-[var(--sv-motion-duration-base)]',
            open && 'ui:[transform:rotate(180deg)]',
          )}
        />
      </button>
      <div
        id={contentId}
        data-open={open}
        inert={!open || undefined}
        className={cn(
          'ui:grid ui:transition-[grid-template-rows] ui:duration-[var(--sv-motion-duration-base)]',
          open ? 'ui:grid-rows-[1fr]' : 'ui:grid-rows-[0fr]',
        )}
      >
        {/* A little wider than what is in it, whose focus rings would be cut off at the sides. */}
        <div className="ui:-mx-1 ui:min-h-0 ui:overflow-hidden ui:px-1 ui:text-sm ui:text-foreground">
          <div className="ui:pt-1 ui:pb-3">{children}</div>
        </div>
      </div>
    </div>
  );
}
