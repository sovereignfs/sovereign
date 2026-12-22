import type { CSSProperties } from 'react';
import { cn } from '../../lib/cn';

export interface SkeletonProps {
  /** `text` is a line as high as the letters of the text it stands for; `circle` is for an avatar. */
  shape?: 'block' | 'text' | 'circle';
  /** For `text`: how many lines, the last of them shorter. */
  lines?: number;
  /** A number is pixels. A block and a line are as wide as what they are in when this is left out. */
  width?: number | string;
  height?: number | string;
  className?: string;
}

/**
 * Skeleton — the place of something that is loading, in its shape and size, so that nothing moves when it comes. From shadcn/ui's
 * `skeleton`.
 *
 * It says nothing to a screen reader: give what it is in `aria-busy="true"`, and a name. For a wait with no shape to show, use `Spinner`.
 */
export function Skeleton({ shape = 'block', lines = 1, width, height, className }: SkeletonProps) {
  const look = 'ui:animate-pulse ui:bg-border';
  const style: CSSProperties = { width, height };

  if (shape === 'text') {
    return (
      <span
        aria-hidden
        data-slot="skeleton"
        className={cn('ui:flex ui:w-full ui:flex-col', className)}
        style={{ width }}
      >
        {Array.from({ length: Math.max(1, lines) }, (_, at) => (
          // As high as a line of the text around it, with a bar as high as its letters.
          <span key={at} className="ui:flex ui:h-[1lh] ui:items-center">
            <span
              className={cn(
                look,
                'ui:block ui:h-[0.75em] ui:rounded-sm',
                lines > 1 && at === lines - 1 ? 'ui:w-3/5' : 'ui:w-full',
              )}
              style={{ height }}
            />
          </span>
        ))}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      data-slot="skeleton"
      className={cn(
        look,
        'ui:block ui:shrink-0',
        shape === 'circle'
          ? 'ui:size-control-md ui:rounded-full'
          : 'ui:h-4 ui:w-full ui:rounded-md',
        className,
      )}
      style={style}
    />
  );
}
