import type { ReactNode } from 'react';
import { Icon } from '../Icon/Icon';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';

export interface BreadcrumbItem {
  label: string;
  /** Omit for the current page — rendered as plain text with aria-current. */
  href?: string;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  /** Renders a linked item. Defaults to a plain `<a href>`, which causes a
   * full page reload — pass Next's `<Link>` (or equivalent) to keep
   * navigation client-side, which matters inside overlay-shell plugins
   * where a full reload breaks the router.back()-driven dismiss flow. */
  renderLink?: (item: BreadcrumbItem, children: ReactNode) => ReactNode;
  className?: string;
  'aria-label'?: string;
}

/** Breadcrumb — where a page stands, and the way back up. From shadcn/ui's `breadcrumb`. */
export function Breadcrumb({
  items,
  renderLink,
  className,
  'aria-label': ariaLabel = 'Breadcrumb',
}: BreadcrumbProps) {
  return (
    <nav aria-label={ariaLabel} data-slot="breadcrumb" className={cn('ui:min-w-0', className)}>
      <ol className="ui:flex ui:flex-wrap ui:items-center ui:gap-1 ui:m-0 ui:p-0 ui:list-none">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={item.label + index} className="ui:inline-flex ui:items-center ui:gap-1">
              {item.href ? (
                renderLink ? (
                  renderLink(item, item.label)
                ) : (
                  <a
                    href={item.href}
                    className={cn(
                      'ui:rounded-sm ui:text-sm ui:text-muted-foreground ui:hover:text-foreground ui:hover:underline',
                      focusRing,
                    )}
                  >
                    {item.label}
                  </a>
                )
              ) : (
                <span className="ui:text-sm ui:font-medium ui:text-foreground" aria-current="page">
                  {item.label}
                </span>
              )}
              {!isLast && (
                <Icon
                  name="chevron-right"
                  size="xs"
                  aria-hidden
                  className="ui:shrink-0 ui:text-muted-foreground"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
