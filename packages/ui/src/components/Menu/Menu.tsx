'use client';

import { type ReactElement, useRef } from 'react';
import { useIsMobile } from '../../hooks';
import { OVERLAY_FOCUSABLE_SELECTOR } from '../../overlay-shell';
import type { MenuEntry } from './entries';
import { FloatingMenu } from './FloatingMenu';
import { MenuDrawer } from './MenuDrawer';

export { MenuEntries } from './entries';
export type { MenuEntry, MenuItem, MenuLabel, MenuSeparator } from './entries';

export interface MenuProps {
  /** The element that opens the menu — rendered as-is; the caller wires its
   *  onClick to flip `open` (same controlled pattern as `Popover`). */
  trigger: ReactElement;
  open: boolean;
  onClose: () => void;
  items: MenuEntry[];
  'aria-label': string;
  /** The edge of the trigger the menu lines up with; it moves where it would not fit. Default: `right`. Has no effect on a phone, where
   *  the menu is a full-width `Drawer`. */
  align?: 'left' | 'right';
  /** In pixels, or `'trigger'` for the trigger's own. Default: 288. Has no effect on a phone. */
  width?: number | 'trigger';
}

/**
 * Menu — a list of actions: beside its trigger on a wide screen, a drawer from the bottom on a phone. The items may be actions, links,
 * choices of a set (`checked`), section headings (`type: 'label'`) and lines (`type: 'separator'`).
 *
 * The arrow keys, Home, End and the first letters of an item move through it, and Escape and a press outside close it (Base UI's menu,
 * drawn as shadcn/ui's `dropdown-menu`). Opened from the keyboard, it starts on the first item. Focus goes back to the trigger.
 *
 * Selecting an item both closes the menu and calls its `onSelect` — a consumer's `onSelect` never needs to call `onClose` itself.
 */
export function Menu({
  trigger,
  open,
  onClose,
  items,
  'aria-label': ariaLabel,
  align = 'right',
  width = 288,
}: MenuProps) {
  const isMobile = useIsMobile();
  const triggerRef = useRef<HTMLDivElement>(null);

  if (isMobile) {
    return (
      <>
        {trigger}
        <MenuDrawer open={open} onClose={onClose} items={items} aria-label={ariaLabel} />
      </>
    );
  }

  return (
    <div ref={triggerRef} className="ui:relative ui:inline-flex">
      {trigger}
      <FloatingMenu
        open={open}
        onClose={onClose}
        items={items}
        aria-label={ariaLabel}
        align={align}
        width={width}
        anchor={triggerRef}
        triggerRef={triggerRef}
        opener={() =>
          triggerRef.current?.querySelector<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR) ?? null
        }
      />
    </div>
  );
}
