'use client';

import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Surface, surfaceMove } from '../Dialog/Surface';
import { OverlayHeader } from '../OverlayHeader/OverlayHeader';

export interface SheetProps {
  /** Whether the sheet is shown. When false, nothing renders. */
  open: boolean;
  /** Called on Esc, or the built-in `OverlayHeader`'s close button. There is
   *  no scrim to tap — a Sheet replaces the content area it fills, not a
   *  layer floating above it (see the component doc comment). */
  onClose: () => void;
  /** Accessible name for the sheet. Defaults to `title` when omitted. */
  'aria-label'?: string;
  /** Renders a built-in `OverlayHeader` (title + close, optional back button
   *  and trailing action). Omit when the content supplies its own header —
   *  e.g. a form whose title doubles as an editable field. */
  title?: string;
  /** Forwarded to `OverlayHeader` — see its own `onBack` doc. Has no effect
   *  without `title`. */
  onBack?: () => void;
  /** Forwarded to `OverlayHeader`'s trailing-action slot. Has no effect
   *  without `title`. */
  headerAction?: ReactNode;
  /**
   * Which edge the panel slides in from. Defaults to `'bottom'` (detail
   * views, forms — content the user is reaching down into). `'top'` suits a
   * short options/actions menu opened from a header button near the top of
   * the screen, where sliding up from the bottom would travel past empty
   * space before reaching content that visually belongs near the trigger.
   */
  slideFrom?: 'bottom' | 'top';
  children: ReactNode;
}

/**
 * Sheet — a page over a phone's page: it fills what is between the frame's header and footer, which stay in sight and in use, and slides
 * in from an edge. A wide screen shows the same content beside the rest, and has no sheet.
 *
 * It takes the place of what it covers, so there is no scrim and nothing outside to press: Escape and its own buttons call `onClose`.
 * The content gives its own padding, and may keep a row of its own in place while it scrolls.
 */
export function Sheet({
  open,
  onClose,
  'aria-label': ariaLabel,
  title,
  onBack,
  headerAction,
  slideFrom = 'bottom',
  children,
}: SheetProps) {
  return (
    <Surface
      open={open}
      onClose={onClose}
      data-slot="sheet"
      data-from={slideFrom}
      aria-label={ariaLabel ?? title}
      backdropClassName={null}
      viewportClassName="ui:inset-x-0 ui:top-[var(--sv-shell-header-height,0)] ui:bottom-[var(--sv-shell-footer-height,0)]"
      className={cn(
        'ui:h-full ui:w-full ui:bg-background ui:text-foreground',
        surfaceMove,
        slideFrom === 'top'
          ? 'ui:data-starting-style:[transform:translateY(-100%)] ui:data-ending-style:[transform:translateY(-100%)]'
          : 'ui:data-starting-style:[transform:translateY(100%)] ui:data-ending-style:[transform:translateY(100%)]',
      )}
    >
      {title && (
        <OverlayHeader
          title={title}
          onClose={onClose}
          {...(onBack ? { onBack } : {})}
          action={headerAction}
        />
      )}
      {/* `none` and not `contain`, or a row the content keeps in place would move with the bounce at the top. */}
      <div
        data-slot="sheet-content"
        className="ui:min-h-0 ui:flex-auto ui:overflow-y-auto ui:overscroll-none"
      >
        {children}
      </div>
    </Surface>
  );
}
