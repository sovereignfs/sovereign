import { Fragment, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { tabClass } from '../Tabs/look';
import { TabStrip } from '../Tabs/TabStrip';

export interface NavTabItem {
  label: string;
  href: string;
  active?: boolean;
}

/** Props to spread onto a consumer-supplied link element — keeps NavTabs' own
 * class names and a11y attributes in sync with whatever the consumer renders. */
export interface NavTabLinkProps {
  href: string;
  className: string;
  'aria-current': 'page' | undefined;
  children: ReactNode;
}

export interface NavTabsProps {
  items: NavTabItem[];
  className?: string;
  'aria-label'?: string;
  /** Render a tab as something other than a plain `<a href>` — e.g. Next's
   * `<Link replace>` inside an overlay-shell plugin, where a full page
   * navigation would break the dialog's history contract. Receives the item
   * plus the class name/aria attributes NavTabs would otherwise apply. */
  renderLink?: (item: NavTabItem, linkProps: NavTabLinkProps) => ReactNode;
}

/**
 * NavTabs — tabs that are links to pages: `Tabs`' look on a `nav`, and the current page marked for a screen reader. Each is a stop for Tab, as
 * links are. They wrap on a wide screen, and on a phone scroll sideways with the current one in view.
 */
export function NavTabs({ items, className, 'aria-label': ariaLabel, renderLink }: NavTabsProps) {
  return (
    <TabStrip
      as="nav"
      data-slot="nav-tabs"
      chosen={items.find((item) => item.active)?.href}
      className={cn('ui:not-phone:flex-wrap', className)}
      aria-label={ariaLabel ?? 'Page navigation'}
    >
      {items.map((item) => {
        const linkProps: NavTabLinkProps = {
          href: item.href,
          className: tabClass(item.active ?? false),
          'aria-current': item.active ? 'page' : undefined,
          children: item.label,
        };
        return (
          <Fragment key={item.href}>
            {renderLink ? (
              renderLink(item, linkProps)
            ) : (
              <a
                href={linkProps.href}
                className={linkProps.className}
                aria-current={linkProps['aria-current']}
              >
                {linkProps.children}
              </a>
            )}
          </Fragment>
        );
      })}
    </TabStrip>
  );
}
