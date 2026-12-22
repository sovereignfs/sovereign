'use client';

import { type PointerEvent as ReactPointerEvent, type ReactNode, useRef } from 'react';
import { cn } from '../../lib/cn';
import { Surface, surfaceMove } from '../Dialog/Surface';
import { OverlayHeader } from '../OverlayHeader/OverlayHeader';

export interface DrawerProps {
  /** Whether the drawer is shown. When false, nothing renders. */
  open: boolean;
  /** Called on Esc, scrim click, or a swipe-down past the dismiss threshold. */
  onClose: () => void;
  /** Accessible name for the drawer panel (sets `aria-label`). */
  'aria-label'?: string;
  /** `'content'` (default) sizes to content, capped at 80dvh. `'half'` fixes
   *  the panel to 50dvh regardless of content — per the design-system's
   *  "half screen or less" convention for Drawer, this is the only other
   *  supported size; taller content should use `Sheet` instead. */
  snapHeight?: 'content' | 'half';
  /** Renders a built-in `OverlayHeader` (title + close) below the grab
   *  handle. Omit when the content supplies its own header, or none is
   *  needed at all — e.g. the mobile shell's Apps drawer, whose grab handle
   *  and swipe-down/scrim-tap dismissal are enough on their own. Mirrors
   *  `Sheet`'s identical `title` prop. */
  title?: string;
  children: ReactNode;
}

// How far down the handle is drawn before letting go closes the drawer, in pixels.
const SWIPE_DISMISS_THRESHOLD_PX = 100;

/** Over a phone's footer, where the frame has one, so that the panel is not behind it. */
const ABOVE_FOOTER = 'ui:inset-0 ui:bottom-[var(--sv-shell-footer-height,0)]';

/**
 * Drawer — a panel from the bottom of the window, over a scrim: a phone's menu, a picker, a short list. Escape, a press on the scrim and
 * drawing its handle down each call `onClose`.
 *
 * Only the handle is drawn: a drag that starts in the content scrolls the content. The panel clears the home indicator, and gives no
 * padding: content that needs a gutter brings it. Look from shadcn/ui's `drawer`. The drag is ours: Base UI's drawer would add its
 * snap points and nested stacks to every page that has a menu.
 */
export function Drawer({
  open,
  onClose,
  'aria-label': ariaLabel,
  snapHeight = 'content',
  title,
  children,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);

  function startDrag(event: ReactPointerEvent) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartY.current = event.clientY;
  }

  // Straight onto the element, with no transition: it is under the finger, and a render for each move would lag behind.
  function drag(event: ReactPointerEvent) {
    const panel = panelRef.current;
    if (dragStartY.current === null || !panel) return;
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${Math.max(0, event.clientY - dragStartY.current)}px)`;
  }

  /** Lets go: from where it was left the panel goes on down, or back up. A drag the browser took away (`pointercancel`) never closes it. */
  function release(event: ReactPointerEvent, mayClose: boolean) {
    const start = dragStartY.current;
    dragStartY.current = null;
    if (start === null) return;
    const panel = panelRef.current;
    if (panel) {
      panel.style.transform = '';
      panel.style.transition = '';
    }
    if (mayClose && event.clientY - start > SWIPE_DISMISS_THRESHOLD_PX) onClose();
  }

  return (
    <Surface
      open={open}
      onClose={onClose}
      panelRef={panelRef}
      data-slot="drawer"
      data-size={snapHeight}
      aria-label={ariaLabel ?? title}
      backdropClassName={ABOVE_FOOTER}
      viewportClassName={cn(ABOVE_FOOTER, 'ui:items-end')}
      className={cn(
        'ui:w-full ui:bg-card ui:text-card-foreground ui:border-t ui:border-border ui:[border-radius:var(--sv-radius-3xl)_var(--sv-radius-3xl)_0_0] ui:[box-shadow:var(--sv-shadow-overlay)]',
        'ui:data-starting-style:[transform:translateY(100%)] ui:data-ending-style:[transform:translateY(100%)]',
        surfaceMove,
        snapHeight === 'half' ? 'ui:h-[50dvh]' : 'ui:max-h-[80dvh]',
      )}
    >
      {/* For a finger or a mouse alone: Escape and the scrim are the ways out for everyone else. */}
      <div
        data-slot="drawer-handle"
        className="ui:flex ui:h-touch ui:w-full ui:shrink-0 ui:cursor-grab ui:touch-none ui:items-center ui:justify-center ui:active:cursor-grabbing"
        aria-hidden="true"
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={(event) => release(event, true)}
        onPointerCancel={(event) => release(event, false)}
      >
        <span className="ui:h-1 ui:w-9 ui:rounded-full ui:bg-input" />
      </div>
      {title && <OverlayHeader title={title} onClose={onClose} />}
      <div
        data-slot="drawer-content"
        className="ui:min-h-0 ui:flex-auto ui:overflow-y-auto ui:overscroll-contain ui:pb-[env(safe-area-inset-bottom)] ui:[scrollbar-width:none]"
      >
        {children}
      </div>
    </Surface>
  );
}
