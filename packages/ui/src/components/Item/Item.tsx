import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { focusRingInside } from '../../lib/focus';

export interface ItemProps {
  leading?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  /** Renders as a button when given; a plain row otherwise. */
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Item — generic row primitive: leading slot, title + optional description,
 * trailing slot. The building block for settings rows, list rows, and
 * menu-adjacent rows that don't fit `Menu`'s own item shape. From shadcn/ui's
 * `item`.
 */
export function Item({
  leading,
  title,
  description,
  trailing,
  onClick,
  disabled,
  className,
}: ItemProps) {
  const interactive = Boolean(onClick);
  const classes = cn(
    'ui:flex ui:items-center ui:gap-3 ui:w-full ui:min-h-control-md ui:px-3 ui:py-2 ui:rounded-md ui:text-left ui:font-sans',
    interactive &&
      cn(
        'ui:cursor-pointer ui:hover:not-disabled:bg-muted ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
        focusRingInside,
      ),
    className,
  );

  const content = (
    <>
      {leading && <span className="ui:flex ui:shrink-0 ui:items-center">{leading}</span>}
      <span className="ui:flex ui:flex-1 ui:flex-col ui:min-w-0">
        <span className="ui:truncate ui:text-sm ui:font-medium ui:text-foreground">{title}</span>
        {description && (
          <span className="ui:truncate ui:text-caption ui:text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      {trailing && <span className="ui:flex ui:shrink-0 ui:items-center">{trailing}</span>}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        data-slot="item"
        onClick={onClick}
        disabled={disabled}
        className={classes}
      >
        {content}
      </button>
    );
  }

  return (
    <div data-slot="item" className={classes}>
      {content}
    </div>
  );
}
