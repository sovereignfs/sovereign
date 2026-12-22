import { cn } from '../../lib/cn';

export interface MarkerProps {
  /** The number shown in the marker, e.g. 1, 2, 3. */
  index: number;
  /** Accessible label describing the citation, e.g. "Source: Notes". */
  label: string;
  /** Reveals source details (e.g. opens a source trace panel) when given. */
  onClick?: () => void;
  className?: string;
}

/**
 * Marker — inline citation/reference marker, for attributing part of an
 * assistant's answer to a source (matches RFC 0040's "source trace" —
 * Harness shows which plugin/data source informed an answer).
 */
export function Marker({ index, label, onClick, className }: MarkerProps) {
  const classes = cn(
    'ui:mx-px ui:inline-flex ui:h-4 ui:min-w-4 ui:items-center ui:justify-center ui:rounded-full ui:border-0 ui:px-1',
    'ui:bg-muted ui:align-super ui:font-sans ui:text-label ui:leading-none ui:font-semibold ui:text-foreground',
    'ui:focus-visible:outline-2 ui:focus-visible:outline-offset-1 ui:focus-visible:outline-ring',
    onClick && 'ui:cursor-pointer ui:hover:bg-muted-pressed',
    className,
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={label} className={classes}>
        {index}
      </button>
    );
  }

  return (
    <span aria-label={label} className={classes}>
      {index}
    </span>
  );
}
