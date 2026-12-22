'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/cn';
import {
  claimEscape,
  useOverlayFocusCapture,
  useOverlayPortalTarget,
  useOverlayScrollLock,
  useOverlayStack,
} from '../../overlay-shell';
import { Icon } from '../Icon/Icon';
import { OverlayHeader } from '../OverlayHeader/OverlayHeader';

// undefined (the default, outside any Provider) means "no Dialog ancestor" —
// distinct from a real setter function, so useOverlaySecondRow can silently
// no-op when called outside a Dialog instead of throwing.
const OverlaySecondRowContext = createContext<((node: ReactNode | null) => void) | undefined>(
  undefined,
);

/**
 * Lets content deep inside a `Dialog` (e.g. a plugin's own route layout,
 * rendered several levels below wherever the `Dialog` itself is
 * instantiated) supply the second-row content of the Dialog's `OverlayHeader`
 * — typically a tab strip. Solves the "double header" problem: without this,
 * a plugin's own tab strip has no way to reach the Dialog's header and ends
 * up rendered a second time, as its own sticky bar, inside the scrolling
 * content area. Reaches the header regardless of whether it's showing via
 * the `header` prop (both breakpoints) or the default `title`-driven mobile
 * bar (mobile only) — see `DialogProps.header`'s own doc comment.
 *
 * A no-op when there is no enclosing `Dialog` (e.g. the same plugin layout
 * also rendered on a plain, non-overlay route) — safe to call unconditionally.
 * Returns whether an enclosing `Dialog` actually received the content, so a
 * caller that also renders its own inline header/tab-strip copy for the
 * no-Dialog case can hide that copy on mobile specifically when this
 * returned `true` (the Dialog's own header is showing it instead there).
 *
 * ```tsx
 * function AccountLayout({ children }) {
 *   const insideOverlay = useOverlaySecondRow(<nav>...tab strip...</nav>);
 *   return <div>{children}</div>;
 * }
 * ```
 */
export function useOverlaySecondRow(node: ReactNode | null): boolean {
  const setSecondRow = useContext(OverlaySecondRowContext);
  useEffect(() => {
    if (!setSecondRow) return;
    setSecondRow(node);
    return () => setSecondRow(null);
  }, [setSecondRow, node]);
  return setSecondRow !== undefined;
}

// BREAKING (packages/ui minor bump + docs/upgrade.md migration note): `xl`
// and `full` were removed here — `full` was a dead alias of `lg` (identical
// CSS), and `xl` was a fixed-width variant with no distinct behavior `auto`
// doesn't now cover better. `auto` sizes to content on BOTH width and
// height, capped rather than fixed on either axis — for content whose
// natural size varies a lot (a card detail modal with an optional
// checklist/comments section) rather than reliably filling a fixed width.
// `lg` is a true fixed 100%/100% box — the panel holds still regardless of
// content, at the cost of always filling the viewport.
//
// `fixed` (added for epic task 14.5, Account's vertical nav): a true fixed
// box like `lg` — width AND height set, content never resizes it — but
// capped rather than filling the viewport. Named distinctly from the
// `lg`'s own fixed-ness. For a plugin that needs a stable
// footprint (e.g. one whose route tree includes a client-side redirect
// through a near-empty intermediate page — `auto`/`sm`/`md`'s
// content-driven sizing would visibly shrink to fit that empty page, then
// grow once the real content lands) without reading as heavy as `lg`'s
// full-screen box for what is a compact settings surface.
export type DialogSize = 'sm' | 'md' | 'lg' | 'auto' | 'fixed';

export interface DialogProps {
  /** Whether the dialog is shown. When false, nothing renders. */
  open: boolean;
  /** Called on Esc, scrim click, or the close button. */
  onClose: () => void;
  /** Panel size on desktop. Mobile always renders as a full-screen sheet. */
  size?: DialogSize;
  /** Accessible name for the dialog (sets `aria-label` on the panel). Falls
   *  back to `title` when omitted — this still applies even when `header` is
   *  used instead of `title` for the visible header (see `header`'s own doc
   *  comment), so pass `aria-label` explicitly in that case if `title` is
   *  also omitted. */
  'aria-label'?: string;
  /** Shown in the top bar alongside the close button, on mobile only —
   *  desktop has no header row by default (see `header` for that). Ignored
   *  as visible content when `header` is provided; still used as the
   *  `aria-label` fallback either way. */
  title?: string;
  /** Renders a persistent header row (via the same `OverlayHeader` component
   *  `title` alone only shows on mobile) on **both** desktop and mobile —
   *  the "Header + Body" / "Header + Body + Footer" shapes. Supersedes
   *  `title` for visible content when provided; `title` remains the
   *  `aria-label` fallback if `aria-label` is also omitted. Omitting both
   *  `header` and `footer` is "Body only" — today's default, unchanged. */
  header?: ReactNode;
  /** Renders a persistent footer row below the scrollable body — pinned on
   *  both desktop and mobile the same way `header`/the mobile title bar are
   *  (a non-scrolling flex sibling, not `position: sticky`): only the region
   *  between header and footer scrolls. Typically action buttons (Save/
   *  Cancel). Omit for no footer — today's default, where any actions live
   *  inside `children` and scroll with the rest of the body. Layout-agnostic
   *  (no built-in button alignment) — arrange the footer's own content as
   *  needed, same as `children`. */
  footer?: ReactNode;
  /** Forwarded to the active `OverlayHeader` instance's own `rowClassName`
   *  (whichever is showing — `header` or the mobile `title` bar) — restyle
   *  the title row (e.g. tighter padding to match a consumer's own compact
   *  header elsewhere) without changing its title/close layout. */
  rowClassName?: string;
  /** Forwarded to the active `OverlayHeader` instance's own `titleClassName`
   *  — restyle the title text (e.g. a smaller font size to match a
   *  consumer's own compact header elsewhere). */
  titleClassName?: string;
  /** The body fills the panel edge to edge, with no padding and no scrolling of its own: for content that lays out and
   *  scrolls its own regions (`SettingsDialog`'s navigation and section). Off by default. */
  flush?: boolean;
  /** On a phone: `sheet` (default) is the whole screen, `card` the same box as on a wide screen, near the top so that the keyboard does
   *  not cover it. For something small, as `FormDialog` is. A card has the close button in its corner and no title bar of its own. */
  phone?: 'sheet' | 'card';
  children: ReactNode;
}

/** What lasts as long as the panel is in the page, its way out included: the page behind does not scroll, and focus is in here. */
function WhileShown({ panelRef }: { panelRef: RefObject<HTMLDivElement | null> }) {
  useOverlayScrollLock(true);
  useOverlayFocusCapture(panelRef, true);
  return null;
}

/**
 * The panel's width and height for each size on a wide screen. `sm` and `md` are as tall as their content, up to a limit, and the content
 * then scrolls; `auto` is as wide as its content too; `lg` and `fixed` hold still whatever is in them. None is larger than the window
 * less its margin.
 */
const sizes: Record<DialogSize, string> = {
  sm: 'ui:w-[24rem] ui:max-w-full ui:max-h-[min(28rem,100%)]',
  md: 'ui:w-[36rem] ui:max-w-full ui:max-h-[min(42rem,100%)]',
  auto: 'ui:w-fit ui:min-w-[min(24rem,100%)] ui:max-w-[min(48rem,100%)] ui:max-h-[min(48rem,100%)]',
  fixed: 'ui:w-[64rem] ui:max-w-full ui:h-[44rem] ui:max-h-full',
  lg: 'ui:w-full ui:h-full',
};

const FADE =
  'ui:transition-opacity ui:duration-[var(--sv-motion-duration-base)] ui:ease-[var(--sv-motion-ease-out)]';
const MOVE =
  'ui:transition-[opacity,transform] ui:duration-[var(--sv-motion-duration-base)] ui:ease-[var(--sv-motion-ease-out)]';
const CARD =
  'ui:rounded-2xl ui:border ui:border-input ui:bg-card ui:[box-shadow:var(--sv-shadow-dialog)] ' +
  'ui:data-starting-style:opacity-0 ui:data-starting-style:[transform:scale(0.96)] ui:data-ending-style:opacity-0 ui:data-ending-style:[transform:scale(0.96)]';
/** On a phone the whole of the screen the frame leaves, which slides up as a page does. */
const PHONE_PAGE =
  'ui:phone:h-full ui:phone:w-full ui:phone:min-w-0 ui:phone:max-w-none ui:phone:max-h-none ui:phone:rounded-none ui:phone:border-0 ui:phone:bg-background ui:phone:[box-shadow:none] ' +
  'ui:phone:data-starting-style:opacity-100 ui:phone:data-starting-style:[transform:translateY(100%)] ui:phone:data-ending-style:opacity-100 ui:phone:data-ending-style:[transform:translateY(100%)]';

/**
 * Dialog — a box over the page, which waits until it is closed: by Escape, a press outside it or its close button, each of which calls
 * `onClose`. What that does is the caller's: a dialog that has an address goes back.
 *
 * Focus goes into it, stays in it and returns to what opened it; the page behind does not scroll. It is drawn in the shell's root and not
 * where it stands in the tree, so it covers the window even when opened from another overlay: context and events follow the tree, while
 * a stylesheet that reaches into it from an ancestor does not. On a phone it is the whole screen, unless `phone` is `card`.
 *
 * With `header` the title row is shown everywhere, with `footer` a row of buttons; both stay while the body scrolls. Behaviour from
 * Base UI, look from shadcn/ui's `dialog`.
 */
export function Dialog({
  open,
  onClose,
  size = 'lg',
  'aria-label': ariaLabel,
  title,
  header,
  footer,
  rowClassName,
  titleClassName,
  flush = false,
  phone = 'sheet',
  children,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [secondRow, setSecondRow] = useState<ReactNode | null>(null);
  const portalTarget = useOverlayPortalTarget();
  const overlayId = useOverlayStack(open);
  const card = phone === 'card';

  return (
    <DialogPrimitive.Root
      open={open && portalTarget !== null}
      // Focus is kept in and the rest hidden from a screen reader; the page's scroll is locked by `WhileShown`, with every other overlay's.
      modal="trap-focus"
      onOpenChange={(next, details) => {
        if (next) return;
        if (details.reason === 'escape-key' && !claimEscape(overlayId.current, details.event)) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <DialogPrimitive.Portal container={portalTarget}>
        <DialogPrimitive.Backdrop
          data-slot="dialog-overlay"
          className={cn(
            'ui:fixed ui:inset-0 ui:top-[var(--sv-dialog-inset-top,0)] ui:z-[100] ui:bg-scrim ui:backdrop-blur-[var(--sv-overlay-blur)]',
            'ui:data-starting-style:opacity-0 ui:data-ending-style:opacity-0',
            FADE,
            !card && 'ui:phone:hidden',
          )}
        />
        <DialogPrimitive.Viewport
          data-slot="dialog-viewport"
          className={cn(
            // Past a fixed sidebar on the left, and under a phone's header and over its footer, where the frame says it has them.
            'ui:fixed ui:inset-0 ui:top-[var(--sv-dialog-inset-top,0)] ui:z-[100] ui:flex ui:items-center ui:justify-center',
            'ui:p-8 ui:pl-[calc(var(--sv-dialog-inset-left,0px)+var(--sv-space-8))]',
            'ui:phone:bottom-[var(--sv-shell-footer-height,0)]',
            card ? 'ui:phone:items-start ui:phone:p-4' : 'ui:phone:p-0',
          )}
        >
          <DialogPrimitive.Popup
            ref={panelRef}
            data-slot="dialog"
            data-size={size}
            aria-modal="true"
            aria-label={ariaLabel ?? title}
            // `WhileShown` moves focus, and back.
            initialFocus={false}
            finalFocus={false}
            className={cn(
              'ui:relative ui:flex ui:flex-col ui:overflow-hidden ui:text-card-foreground ui:outline-none',
              CARD,
              MOVE,
              sizes[size],
              card ? 'ui:phone:h-auto ui:phone:max-h-full' : PHONE_PAGE,
            )}
          >
            <WhileShown panelRef={panelRef} />
            {header ? (
              <OverlayHeader
                title={header}
                onClose={onClose}
                secondRow={secondRow}
                variant={flush ? 'dialog-bar' : 'dialog'}
                rowClassName={rowClassName}
                titleClassName={titleClassName}
              />
            ) : (
              <>
                {/* On a phone the title and the close button are the bar of a page; on a wide screen there is only the button, in the corner. */}
                {!card && (
                  <OverlayHeader
                    title={title}
                    onClose={onClose}
                    secondRow={secondRow}
                    className="ui:hidden ui:phone:block"
                    rowClassName={rowClassName}
                    titleClassName={titleClassName}
                  />
                )}
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className={cn(
                    // Over a header of the content's own that stays in place while it scrolls.
                    'ui:absolute ui:top-2 ui:right-2 ui:z-[2] ui:inline-flex ui:size-control-sm ui:items-center ui:justify-center ui:rounded-md',
                    'ui:text-foreground ui:cursor-pointer ui:hover:bg-muted',
                    'ui:focus-visible:outline-2 ui:focus-visible:outline-offset-2 ui:focus-visible:outline-ring',
                    !card && 'ui:phone:hidden',
                  )}
                >
                  <Icon name="x" size="sm" aria-hidden={true} />
                </button>
              </>
            )}
            <div
              data-slot="dialog-content"
              className={cn(
                // The panel gives the page's gutter, so a `PageContainer` in it stands its own down.
                'ui:flex-auto ui:[--sv-page-gutter:0px] ui:overscroll-none',
                flush
                  ? 'ui:flex ui:min-h-0 ui:flex-col ui:overflow-hidden'
                  : 'ui:overflow-x-hidden ui:overflow-y-auto ui:p-4 ui:[scrollbar-width:thin] ui:[scrollbar-color:var(--sv-color-border-strong)_transparent]',
                // Under a header that has no line, only what a first field's focus ring needs.
                header !== undefined && !flush && 'ui:not-phone:pt-1',
              )}
            >
              <OverlaySecondRowContext.Provider value={setSecondRow}>
                {children}
              </OverlaySecondRowContext.Provider>
            </div>
            {footer && (
              <div
                data-slot="dialog-footer"
                className="ui:shrink-0 ui:border-t ui:border-border ui:bg-tint ui:p-4"
              >
                {footer}
              </div>
            )}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
