import type { ReactNode } from 'react';
import { Icon, type IconName } from '../Icon/Icon';
import { cn } from '../../lib/cn';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error' | 'neutral';

/** Sensible default icon per variant. `neutral` has none — there's no
 * universal "neutral" glyph, so it stays icon-less unless `icon` is set
 * explicitly. */
const DEFAULT_ICON: Record<AlertVariant, IconName | undefined> = {
  info: 'info',
  success: 'circle-check',
  warning: 'alert-triangle',
  error: 'circle-x',
  neutral: undefined,
};

const LOOK: Record<AlertVariant, string> = {
  info: 'ui:bg-info-surface ui:border-info-border ui:text-info',
  success: 'ui:bg-success-surface ui:border-success-border ui:text-success',
  warning: 'ui:bg-warning-surface ui:border-warning-border ui:text-warning',
  error: 'ui:bg-destructive-surface ui:border-destructive-border ui:text-destructive',
  neutral: 'ui:bg-muted ui:border-border ui:text-foreground',
};

export interface AlertProps {
  variant: AlertVariant;
  heading?: string;
  /** Leading icon next to the heading. Defaults to a per-variant icon (see
   * `DEFAULT_ICON`) — pass an `IconName` to override it, or `false` to
   * suppress the icon entirely. Purely decorative: the variant's colour and
   * `heading`/`children` text already carry the meaning. */
  icon?: IconName | false;
  children: ReactNode;
  id?: string;
  className?: string;
}

/**
 * Alert — inline, non-dismissible banner. From shadcn/ui's `alert`.
 *
 * Distinct from `Toast` (transient, auto-dismissing) and `SystemBanner`
 * (instance-wide): Alert is for in-context messaging — form-level errors,
 * or explaining an empty/blocked state.
 *
 * `role="alert"` for `error` (interrupts screen readers immediately, since
 * an error demands attention); `role="status"` for the other variants
 * (announced politely, without interrupting).
 */
export function Alert({ variant, heading, icon, children, id, className }: AlertProps) {
  const resolvedIcon = icon === undefined ? DEFAULT_ICON[variant] : icon || undefined;

  return (
    <div
      id={id}
      role={variant === 'error' ? 'alert' : 'status'}
      data-slot="alert"
      data-variant={variant}
      className={cn(
        'ui:flex ui:items-start ui:gap-2 ui:px-4 ui:py-3 ui:border ui:rounded-md ui:text-sm',
        LOOK[variant],
        className,
      )}
    >
      {resolvedIcon && (
        // Level with the first line of the text, and not with the middle of the box.
        <Icon name={resolvedIcon} size="sm" className="ui:shrink-0 ui:mt-0.5" aria-hidden />
      )}
      <div className="ui:flex ui:flex-col ui:gap-1 ui:min-w-0 ui:wrap-anywhere">
        {heading && <p className="ui:m-0 ui:font-semibold">{heading}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
