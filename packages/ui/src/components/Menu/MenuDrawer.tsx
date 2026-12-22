'use client';

import { Drawer } from '../Drawer/Drawer';
import { MenuEntries, type MenuEntry } from './entries';

/** A menu on a phone: its items in a drawer from the bottom. */
export function MenuDrawer({
  open,
  onClose,
  items,
  'aria-label': ariaLabel,
}: {
  open: boolean;
  onClose: () => void;
  items: MenuEntry[];
  'aria-label': string;
}) {
  return (
    <Drawer open={open} onClose={onClose} aria-label={ariaLabel}>
      <MenuEntries
        items={items}
        onSelect={(entry) => {
          onClose();
          entry.onSelect?.();
        }}
      />
    </Drawer>
  );
}
