import type { CSSProperties, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { thinScrollbar } from '../../lib/scrollbar';

export interface ScrollAreaProps {
  children: ReactNode;
  /** Constrains the scrollable direction; content taller/wider than this scrolls. */
  maxHeight?: string | number;
  maxWidth?: string | number;
  className?: string;
}

/**
 * ScrollArea — a box that scrolls, with a thin scrollbar in our colours. The scrolling is the browser's own: shadcn/ui's draws a scrollbar
 * over it in script, at 5 KB, for the same look.
 */
export function ScrollArea({ children, maxHeight, maxWidth, className }: ScrollAreaProps) {
  const style: CSSProperties = {};
  if (maxHeight !== undefined) style.maxHeight = maxHeight;
  if (maxWidth !== undefined) style.maxWidth = maxWidth;

  return (
    <div
      data-slot="scroll-area"
      className={cn('ui:overflow-auto ui:overscroll-contain', thinScrollbar, className)}
      style={style}
    >
      {children}
    </div>
  );
}
