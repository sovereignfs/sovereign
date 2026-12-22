import { cn } from '../../lib/cn';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}

const SIZE: Record<NonNullable<SpinnerProps['size']>, string> = {
  sm: 'ui:size-[var(--sv-icon-size-sm)] ui:border-2',
  md: 'ui:size-[var(--sv-icon-size-md)] ui:border-2',
  lg: 'ui:size-[var(--sv-icon-size-lg)] ui:border-3',
};

export function Spinner({ size = 'md', label = 'Loading…', className }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      data-slot="spinner"
      data-size={size}
      className={cn(
        'ui:inline-block ui:shrink-0 ui:rounded-full ui:border-border ui:border-t-primary ui:animate-spin',
        SIZE[size],
        className,
      )}
    />
  );
}
