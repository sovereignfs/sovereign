'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { type CSSProperties, type ReactNode, type RefObject, useRef } from 'react';
import { cn } from '../../lib/cn';
import {
  claimEscape,
  useOverlayFocusCapture,
  useOverlayPortalTarget,
  useOverlayScrollLock,
  useOverlayStack,
} from '../../overlay-shell';

/** A panel's or a scrim's way in and out, at the pace every overlay has. */
const PACE = 'ui:duration-[var(--sv-motion-duration-base)] ui:ease-[var(--sv-motion-ease-out)]';
export const surfaceMove = `ui:transition-[opacity,transform] ${PACE}`;

/** The box of a dialog: the page's raised surface, which grows a little as it comes. */
export const surfaceCard =
  'ui:rounded-2xl ui:border ui:border-input ui:bg-card ui:[box-shadow:var(--sv-shadow-dialog)] ' +
  'ui:data-starting-style:opacity-0 ui:data-starting-style:[transform:scale(0.96)] ui:data-ending-style:opacity-0 ui:data-ending-style:[transform:scale(0.96)]';

/** What lasts as long as the panel is in the page, its way out included: the page behind does not scroll, and focus is in here. */
function WhileShown({ panelRef }: { panelRef: RefObject<HTMLDivElement | null> }) {
  useOverlayScrollLock(true);
  useOverlayFocusCapture(panelRef, true);
  return null;
}

const layers = { overlay: 'ui:z-[100]', viewer: 'ui:z-[110]', over: 'ui:z-[130]' };

/** Where a dialog and its scrim are: all of the window, but for what a frame keeps at the top. */
export const surfaceWindow = 'ui:inset-0 ui:top-[var(--sv-dialog-inset-top,0)]';

export interface SurfaceProps {
  open: boolean;
  /** Called on Escape when nothing is open above it, and on a press on the scrim. */
  onClose: () => void;
  'aria-label'?: string | undefined;
  'aria-roledescription'?: string;
  'aria-describedby'?: string | undefined;
  'data-slot': string;
  'data-size'?: string;
  'data-from'?: string;
  /** `over` is for what may be asked or shown from any other overlay, a phone's header and footer included. */
  layer?: keyof typeof layers;
  /** Where the scrim is, and what else it needs. `null` draws none, for a panel that takes the place of what it covers. */
  backdropClassName: string | null;
  /** Where the panel stands in the window. */
  viewportClassName: string;
  className?: string;
  style?: CSSProperties;
  /** The panel, for one that moves it. */
  panelRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

/**
 * Surface — what every modal overlay is made on, and not exported from the package: `Dialog`, `ConfirmDialog`, `Drawer`, `Sheet` and
 * `PhotoViewer` say only where the panel stands, how it looks and what is in it.
 *
 * Focus goes in, stays in and returns to what opened it, or to what opened the overlay that did; Escape closes one at a time; the page
 * behind does not scroll. It is drawn in the shell's root and not where it stands in the tree. Behaviour from Base UI's dialog.
 */
export function Surface({
  open,
  onClose,
  layer = 'overlay',
  backdropClassName,
  viewportClassName,
  className,
  panelRef: givenRef,
  children,
  ...panel
}: SurfaceProps) {
  const ownRef = useRef<HTMLDivElement>(null);
  const panelRef = givenRef ?? ownRef;
  const viewportRef = useRef<HTMLDivElement>(null);
  const portalTarget = useOverlayPortalTarget();
  const overlayId = useOverlayStack(open);

  return (
    <DialogPrimitive.Root
      open={open && portalTarget !== null}
      // Focus is kept in and the rest hidden from a screen reader; the page's scroll is locked by `WhileShown`, with every other overlay's.
      modal="trap-focus"
      onOpenChange={(next, details) => {
        if (next) return;
        const { event, reason } = details;
        // What stands beside the scrim, as a phone's footer does, is not a way out: its button may be the one that opens and closes this.
        const beside = reason === 'outside-press' && event.target !== viewportRef.current;
        if (beside || (reason === 'escape-key' && !claimEscape(overlayId.current, event))) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <DialogPrimitive.Portal container={portalTarget}>
        {backdropClassName !== null && (
          <DialogPrimitive.Backdrop
            data-slot="dialog-overlay"
            // One opened from another overlay dims that one too.
            forceRender
            className={cn(
              'ui:fixed ui:bg-scrim ui:backdrop-blur-[var(--sv-overlay-blur)]',
              'ui:data-starting-style:opacity-0 ui:data-ending-style:opacity-0 ui:transition-opacity',
              PACE,
              layers[layer],
              backdropClassName,
            )}
          />
        )}
        <DialogPrimitive.Viewport
          data-slot="dialog-viewport"
          ref={viewportRef}
          className={cn('ui:fixed ui:flex', layers[layer], viewportClassName)}
        >
          <DialogPrimitive.Popup
            {...panel}
            ref={panelRef}
            aria-modal="true"
            // `WhileShown` moves focus, and back.
            initialFocus={false}
            finalFocus={false}
            className={cn('ui:flex ui:flex-col ui:overflow-hidden ui:outline-none', className)}
          >
            <WhileShown panelRef={panelRef} />
            {children}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
