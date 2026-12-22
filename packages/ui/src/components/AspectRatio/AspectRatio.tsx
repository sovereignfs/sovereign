import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface AspectRatioProps {
  /** Width / height, e.g. 16 / 9 or 1. */
  ratio: number;
  children: ReactNode;
  className?: string;
}

/** AspectRatio — constrains content (image, video, embed) to a fixed ratio. */
export function AspectRatio({ ratio, children, className }: AspectRatioProps) {
  return (
    <div
      data-slot="aspect-ratio"
      className={cn(
        'ui:relative ui:w-full ui:overflow-hidden ui:rounded-md',
        'ui:*:absolute ui:*:inset-0 ui:*:size-full ui:*:object-cover',
        className,
      )}
      style={{ aspectRatio: ratio }}
    >
      {children}
    </div>
  );
}
