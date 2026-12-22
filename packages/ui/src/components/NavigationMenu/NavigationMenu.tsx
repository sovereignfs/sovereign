'use client';

import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { indexAfterKey } from '../../lib/arrows';
import { cn } from '../../lib/cn';
import { focusRingInside } from '../../lib/focus';
import { OVERLAY_FOCUSABLE_SELECTOR } from '../../overlay-shell';
import { Icon } from '../Icon/Icon';
import { Popover } from '../Popover/Popover';

export interface NavigationMenuItem {
  label: string;
  /** A plain link with no flyout — mutually exclusive with `content`. */
  href?: string;
  /** Flyout panel content shown when this item is triggered. Pass a
   * function instead of a plain node when the content needs to close its
   * own flyout after an action (e.g. `Menubar`'s menu items) — it receives
   * a `close` callback. */
  content?: ReactNode | ((close: () => void) => ReactNode);
}

export interface NavigationMenuProps {
  items: NavigationMenuItem[];
  /** Renders a plain-link item's anchor. Defaults to `<a href>`, which
   * causes a full page reload — pass Next's `<Link>` (or equivalent) to
   * keep navigation client-side. Give the link the `className`, or it is
   * not drawn as the others are. */
  renderLink?: (href: string, children: ReactNode, className: string) => ReactNode;
  'aria-label'?: string;
}

const itemClass = cn(
  focusRingInside,
  'ui:inline-flex ui:min-h-control-md ui:cursor-pointer ui:items-center ui:gap-1 ui:rounded-md ui:border-0 ui:bg-transparent ui:px-3',
  'ui:font-sans ui:text-sm ui:font-medium ui:text-foreground ui:no-underline ui:transition-colors',
  'ui:hover:bg-accent ui:aria-expanded:bg-accent',
);

/**
 * NavigationMenu — a site's sections in a row, each a link or a button that opens a panel with more. For a wide screen; on a phone use
 * `AppFrame`'s menu.
 *
 * A panel opens on a press, and once one is open the pointer opens the next by passing over it. The left and right arrow keys, Home and End
 * go along the row, the down arrow goes into the open panel (opening it first), and Escape closes it. Looks as shadcn/ui's
 * `navigation-menu`.
 */
export function NavigationMenu({
  items,
  renderLink,
  'aria-label': ariaLabel,
}: NavigationMenuProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const id = useId();

  function onKeyDown(event: KeyboardEvent<HTMLLIElement>, index: number) {
    // From the row alone: in a panel the keys are what is in it.
    const own = event.currentTarget.querySelector<HTMLElement>('a, button');
    if (!own || event.target !== own) return;
    if (event.key === 'Escape') {
      setOpenIndex(null);
      own.focus();
      return;
    }
    if (event.key === 'ArrowDown' && items[index]?.content) {
      event.preventDefault();
      setOpenIndex(index);
      // The panel is drawn, and placed, by the frame after next.
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          document
            .getElementById(`${id}-${String(index)}`)
            ?.querySelector<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR)
            ?.focus(),
        ),
      );
      return;
    }
    const next = indexAfterKey(event, index, items.length);
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement?.children[next]
      ?.querySelector<HTMLElement>('a, button')
      ?.focus();
  }

  return (
    <nav aria-label={ariaLabel} data-slot="navigation-menu" className="ui:min-w-0">
      <ul className="ui:m-0 ui:flex ui:list-none ui:items-center ui:gap-1 ui:p-0">
        {items.map((item, index) => {
          const isOpen = openIndex === index;
          return (
            // The keys are those of the link or the button in it, which `renderLink` may have drawn, so they are heard here.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- see above
            <li key={item.label} onKeyDown={(event) => onKeyDown(event, index)}>
              {!item.content ? (
                item.href && renderLink ? (
                  renderLink(item.href, item.label, itemClass)
                ) : (
                  <a href={item.href} className={itemClass}>
                    {item.label}
                  </a>
                )
              ) : (
                <Popover
                  aria-label={item.label}
                  align="left"
                  open={isOpen}
                  onClose={() => setOpenIndex((current) => (current === index ? null : current))}
                  trigger={
                    <button
                      type="button"
                      className={itemClass}
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex((current) => (current === index ? null : index))}
                      // Only with another open already: passing over the row opens nothing by itself.
                      onMouseEnter={() =>
                        setOpenIndex((current) => (current !== null ? index : current))
                      }
                    >
                      {item.label}
                      <Icon
                        name="chevron-down"
                        size="xs"
                        aria-hidden
                        className="ui:text-muted-foreground"
                      />
                    </button>
                  }
                >
                  <div id={`${id}-${String(index)}`}>
                    {typeof item.content === 'function'
                      ? item.content(() => setOpenIndex(null))
                      : item.content}
                  </div>
                </Popover>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
