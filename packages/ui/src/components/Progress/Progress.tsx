import { cn } from '../../lib/cn';

export interface ProgressProps {
  /** 0–100. Values outside that range are clamped. */
  value: number;
  /** Accessible name — Progress has no visible text of its own. */
  label?: string;
  id?: string;
  className?: string;
}

/**
 * Progress — determinate bar. From shadcn/ui's `progress`, without its library:
 * a bar that only shows a number needs no script.
 *
 * `role="progressbar"` with `aria-valuenow`/`aria-valuemin`/`aria-valuemax`
 * so screen readers announce the current value. Indeterminate state is out
 * of scope until a consumer needs it.
 */
export function Progress({ value, label, id, className }: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div
      id={id}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      data-slot="progress"
      className={cn(
        'ui:w-full ui:h-2 ui:overflow-hidden ui:rounded-full ui:bg-primary/10',
        className,
      )}
    >
      <div
        className="ui:h-full ui:rounded-full ui:bg-primary ui:transition-[width] ui:duration-[var(--sv-motion-duration-base)]"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
