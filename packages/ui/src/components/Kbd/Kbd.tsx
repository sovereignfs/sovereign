import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface KbdProps {
  children: ReactNode;
  className?: string;
}

/** Kbd — inline keyboard-key styling. Renders a real `<kbd>` element. From shadcn/ui's `kbd`. */
export function Kbd({ children, className }: KbdProps) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'ui:inline-flex ui:items-center ui:justify-center ui:min-w-[1.5em] ui:px-2 ui:py-1 ui:border ui:border-input ui:rounded-sm',
        'ui:bg-muted ui:font-mono ui:text-xs ui:leading-none ui:text-foreground',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
