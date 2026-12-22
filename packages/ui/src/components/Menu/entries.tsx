'use client';

import type { KeyboardEvent } from 'react';
import { Icon, type IconName } from '../Icon/Icon';
import { menuItemClass, menuLabelClass, menuSeparatorClass, menuTickClass } from './look';

export interface MenuItem {
  type?: 'item';
  label: string;
  /** Optional when `href` is provided (a pure navigation entry needs no
   *  extra callback) — required otherwise. Called before the surface closes
   *  is the caller's job to avoid; `Menu`'s own wiring always closes first,
   *  then calls this. */
  onSelect?: () => void;
  /** Renders the entry as a link (`<a href>`, `role="menuitem"`) instead of
   *  a `<button>` — same href-vs-onClick convention as `MobileAppsDrawer`'s
   *  items. Framework-agnostic (a plain anchor, not `next/link`), matching
   *  every other `packages/ui` href slot. */
  href?: string;
  icon?: IconName;
  /** Styles the item as a destructive action (e.g. "Delete list"). */
  destructive?: boolean;
  disabled?: boolean;
  /**
   * Marks the item as one of a mutually-exclusive set (e.g. the active sort
   * order) — renders a leading checkmark and `role="menuitemradio"` instead
   * of `role="menuitem"`. Pass this on every item in the group, including
   * the unchecked ones, so their labels stay aligned with the checked one's
   * reserved checkmark gutter. Omit entirely for plain action items (e.g.
   * "Delete list") — they render with no reserved leading space at all.
   */
  checked?: boolean;
}

/** A non-interactive section heading above a run of items (e.g. "Sort by"). */
export interface MenuLabel {
  type: 'label';
  label: string;
}

/** A visual divider between sections. */
export interface MenuSeparator {
  type: 'separator';
}

export type MenuEntry = MenuItem | MenuLabel | MenuSeparator;

export function ItemContent({ entry }: { entry: MenuItem }) {
  return (
    <>
      {entry.checked !== undefined && (
        <span className={menuTickClass} aria-hidden>
          {entry.checked && <Icon name="check" size="sm" aria-hidden />}
        </span>
      )}
      {entry.icon && <Icon name={entry.icon} size="sm" aria-hidden />}
      {entry.label}
    </>
  );
}

/** The arrow keys, Home and End go from item to item, as in the floating menu. */
function moveBetweenItems(event: KeyboardEvent<HTMLUListElement>) {
  const items = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])'),
  ];
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next = {
    ArrowDown: items[at + 1] ?? items[0],
    ArrowUp: items[at - 1] ?? items.at(-1),
    Home: items[0],
    End: items.at(-1),
  }[event.key];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/**
 * MenuEntries — a menu's items as a list where it stands, for a surface that is not a floating menu: the drawer `Menu` and `ContextMenu` open
 * on a phone.
 */
export function MenuEntries({
  items,
  onSelect,
}: {
  items: MenuEntry[];
  /** Called after an item's own onSelect — typically the surface's onClose. */
  onSelect: (entry: MenuItem) => void;
}) {
  return (
    // The keys are handled for the items in it, each of which has focus of its own.
    <ul
      className="ui:m-0 ui:flex ui:list-none ui:flex-col ui:p-1"
      role="menu"
      onKeyDown={moveBetweenItems}
    >
      {items.map((entry, index) => {
        // Entries are a static, order-stable list per render — nothing
        // reorders — so an index key is safe here.
        if (entry.type === 'separator') {
          return <li key={index} role="separator" className={menuSeparatorClass} />;
        }
        if (entry.type === 'label') {
          return (
            <li key={index} role="presentation" className={menuLabelClass}>
              {entry.label}
            </li>
          );
        }
        const isCheckable = entry.checked !== undefined;
        return (
          <li key={index} role="none">
            {entry.href ? (
              <a
                role="menuitem"
                href={entry.href}
                className={menuItemClass(entry.destructive)}
                onClick={() => onSelect(entry)}
              >
                <ItemContent entry={entry} />
              </a>
            ) : (
              <button
                role={isCheckable ? 'menuitemradio' : 'menuitem'}
                aria-checked={isCheckable ? entry.checked : undefined}
                type="button"
                className={menuItemClass(entry.destructive)}
                disabled={entry.disabled}
                onClick={() => onSelect(entry)}
              >
                <ItemContent entry={entry} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
