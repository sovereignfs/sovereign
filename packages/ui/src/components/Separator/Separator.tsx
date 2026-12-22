import { cn } from '../../lib/cn';

export interface SeparatorProps {
  /** `vertical` stands between things in a row, as high as the row. */
  orientation?: 'horizontal' | 'vertical';
  /**
   * The line parts two groups that mean different things, so a screen reader says so. Left out, it is only a line: a heading or a list
   * says what belongs together better.
   */
  semantic?: boolean;
  className?: string;
}

/** Separator — a line between two things. It brings no space of its own: the `Stack` or `Row` it is in gives that. From shadcn/ui's `separator`. */
export function Separator({
  orientation = 'horizontal',
  semantic = false,
  className,
}: SeparatorProps) {
  return (
    <div
      data-slot="separator"
      {...(semantic
        ? { role: 'separator', 'aria-orientation': orientation }
        : { 'aria-hidden': true })}
      className={cn(
        'ui:shrink-0 ui:bg-border',
        orientation === 'vertical' ? 'ui:w-px ui:self-stretch' : 'ui:h-px ui:w-full',
        className,
      )}
    />
  );
}
