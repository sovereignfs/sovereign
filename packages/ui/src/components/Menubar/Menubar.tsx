'use client';

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { Menubar as MenubarPrimitive } from '@base-ui/react/menubar';
import { useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { focusRingInside } from '../../lib/focus';
import { claimEscape, useOverlayStack } from '../../overlay-shell';
import type { MenuEntry } from '../Menu/entries';
import { MenuPanel } from '../Menu/FloatingMenu';

export interface MenubarMenu {
  label: string;
  items: MenuEntry[];
}

export interface MenubarProps {
  menus: MenubarMenu[];
  'aria-label'?: string;
}

/**
 * Menubar — the menus of a desktop app, side by side (File, Edit, View). The bar is one stop for Tab: the left and right arrow keys go from
 * menu to menu, open or not, and the down arrow opens one. With one open, the pointer opens the next by passing over it. The items are
 * `Menu`'s. From shadcn/ui's `menubar`, on Base UI.
 */
export function Menubar({ menus, 'aria-label': ariaLabel = 'Menu bar' }: MenubarProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const overlayId = useOverlayStack(openIndex !== null);
  const triggers = useRef<(HTMLButtonElement | null)[]>([]);

  return (
    <MenubarPrimitive
      aria-label={ariaLabel}
      modal={false}
      data-slot="menubar"
      className="ui:flex ui:w-fit ui:items-center ui:gap-1"
    >
      {menus.map((menu, index) => {
        const close = () => setOpenIndex((current) => (current === index ? null : current));
        return (
          <MenuPrimitive.Root
            key={menu.label}
            open={openIndex === index}
            onOpenChange={(next, details) => {
              if (next) {
                setOpenIndex(index);
                return;
              }
              if (
                details.reason === 'escape-key' &&
                !claimEscape(overlayId.current, details.event)
              ) {
                details.cancel();
                return;
              }
              close();
            }}
          >
            <MenuPrimitive.Trigger
              ref={(element: HTMLButtonElement | null) => {
                triggers.current[index] = element;
              }}
              className={cn(
                focusRingInside,
                'ui:inline-flex ui:min-h-control-md ui:cursor-pointer ui:items-center ui:rounded-md ui:border-0 ui:bg-transparent ui:px-3',
                'ui:font-sans ui:text-sm ui:font-medium ui:text-foreground ui:select-none',
                'ui:hover:bg-accent ui:data-popup-open:bg-accent',
              )}
            >
              {menu.label}
            </MenuPrimitive.Trigger>
            <MenuPanel
              items={menu.items}
              choose={(entry) => {
                close();
                entry.onSelect?.();
              }}
              opener={() => triggers.current[index] ?? null}
              align="left"
              width={240}
              aria-label={menu.label}
              startOnFirstItem={false}
            />
          </MenuPrimitive.Root>
        );
      })}
    </MenubarPrimitive>
  );
}
