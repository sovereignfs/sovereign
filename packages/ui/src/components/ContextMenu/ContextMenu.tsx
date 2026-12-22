'use client';

import {
  cloneElement,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useIsMobile, useLongPress } from '../../hooks';
import type { MenuEntry } from '../Menu/entries';
import { FloatingMenu } from '../Menu/FloatingMenu';
import { MenuDrawer } from '../Menu/MenuDrawer';

export interface ContextMenuProps {
  /** The element that gets right-click (desktop) / long-press (touch)
   * behavior — cloned with the trigger handlers, rendered as-is otherwise.
   * Typed with `<any>` props (not a bare `ReactElement`, whose implicit
   * `unknown` props type makes `cloneElement` reject *both* branches of
   * the long-press/onContextMenu union below — an interface value like
   * `LongPressHandlers` isn't assignable to an indexed props type without
   * its own index signature) — the standard, narrowly-scoped escape hatch
   * for "clone an arbitrary child with props not known ahead of time". */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  children: ReactElement<any>;
  items: MenuEntry[];
  'aria-label': string;
}

/**
 * ContextMenu — the menu of the thing under the pointer: a right-click, or the keyboard's own menu key, on a wide screen, where it opens at
 * that point; a long press on a phone, where it is a drawer. It is `Menu` in all else: the arrow keys, Home, End and an item's first
 * letters move through it, and Escape closes it. From shadcn/ui's `context-menu`.
 */
export function ContextMenu({ children, items, 'aria-label': ariaLabel }: ContextMenuProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [point, setPoint] = useState({ x: 0, y: 0 });
  const cameFrom = useRef<HTMLElement | null>(null);

  const longPressHandlers = useLongPress({
    onLongPress: () => setOpen(true),
    disabled: !isMobile,
  });

  function handleContextMenu(e: ReactMouseEvent) {
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) cameFrom.current = document.activeElement;
    setPoint({ x: e.clientX, y: e.clientY });
    setOpen(true);
  }

  const anchor = useMemo(
    () => ({ getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0) }),
    [point],
  );

  const wrappedChild = cloneElement(
    children,
    isMobile ? longPressHandlers : { onContextMenu: handleContextMenu },
  );

  const shared = { open, onClose: () => setOpen(false), items, 'aria-label': ariaLabel };

  return (
    <>
      {wrappedChild}
      {isMobile ? (
        <MenuDrawer {...shared} />
      ) : (
        <FloatingMenu
          {...shared}
          anchor={anchor}
          align="left"
          width={240}
          opener={() => (cameFrom.current?.isConnected ? cameFrom.current : null)}
        />
      )}
    </>
  );
}
