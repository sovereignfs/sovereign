'use client';

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMountTransition, usePrefersReducedMotion } from '../../motion';
import {
  OVERLAY_MOTION_DURATION_MS,
  useOverlayFocusCapture,
  useOverlayKeyboardTrap,
  useOverlayPortalTarget,
  useOverlayScrollLock,
} from '../../overlay-shell';
import { Icon } from '../Icon/Icon';
import { OverlayHeader } from '../OverlayHeader/OverlayHeader';
import styles from './Dialog.module.css';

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
// component's own always-applied `.panel` CSS class (Dialog.module.css),
// not from `lg`'s own fixed-ness. For a plugin that needs a stable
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

/**
 * Dialog — a modal surface (scrim + panel) for overlay-shell plugins and any
 * plugin that needs a dismissable layer. Router-agnostic: the caller decides
 * what `onClose` does (the runtime's `@modal` slot wires it to `router.back()`).
 *
 * Behaviour: Esc and scrim-click dismiss; focus moves into the panel on open and
 * is restored to the previously-focused element on close; Tab is trapped within
 * the panel. Styling references `--sv-*` tokens only; on mobile the panel becomes
 * a full-screen sheet regardless of `size`.
 *
 * Renders through a portal into the shell root (`useOverlayPortalTarget`)
 * rather than where it sits in the tree, so its scrim and panel resolve
 * `position: fixed` against the viewport even when it is opened from inside
 * another overlay. React context and event bubbling follow the React tree,
 * not the DOM, so `useOverlaySecondRow` and a consumer's own click handlers
 * are unaffected; a CSS selector that reaches *into* the overlay from one of
 * its DOM ancestors is not, and has to target the overlay's own content
 * instead.
 *
 * Animated open/close: fade + scale on desktop, slide-up on mobile (matching
 * the "feels like a page push" framing of the mobile sheet). The `open`/
 * `onClose` API is unchanged — closing still stays mounted internally for the
 * exit transition before actually unmounting; `prefers-reduced-motion: reduce`
 * collapses both to near-instant.
 *
 * Three composition shapes, chosen by which of `header`/`footer` are passed:
 * Body only (both omitted — today's default), Header + Body (`header` only),
 * Header + Body + Footer (`header` and `footer`). Whichever of header/footer
 * are present render as non-scrolling flex siblings around `.content`, which
 * stays the only scrollable region in every shape.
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
  const reducedMotion = usePrefersReducedMotion();
  const { mounted, phase } = useMountTransition(
    open,
    reducedMotion ? 0 : OVERLAY_MOTION_DURATION_MS,
  );
  const [secondRow, setSecondRow] = useState<ReactNode | null>(null);
  const portalTarget = useOverlayPortalTarget();

  useOverlayScrollLock(mounted);
  // Gated on `mounted` (the panel is in the DOM) and the portal target, not on `open`: the panel does not exist until the
  // portal mounts, and when `open` flips true it is not rendered until the next commit. A capture keyed on `open` would run
  // against a null ref, both for a Dialog that mounts already open and for one opened later, and never move focus in. Focus
  // goes back when the panel unmounts, after its exit animation.
  useOverlayFocusCapture(panelRef, mounted && portalTarget !== null);
  useOverlayKeyboardTrap(panelRef, open, onClose);

  if (!mounted || !portalTarget) return null;
  const isOpenPhase = phase === 'open';

  // Rendered into the shell root rather than in place — see
  // `useOverlayPortalTarget` for the nesting bug this fixes.
  return createPortal(
    // role="presentation" removes the scrim from the AT (it is purely visual).
    // e.target check lets clicks inside the panel bubble without triggering dismiss.
    // No onKeyDown here — useOverlayKeyboardTrap above already owns Escape via a
    // document-level listener; a second handler here used to double-fire onClose
    // per keypress (the keydown bubbles through this element on its way to
    // document), which is exactly the kind of bug that turns a single Escape
    // press into two router.back() calls for @modal-driven consumers.
    <div
      className={[
        styles.scrim,
        phone === 'card' && styles.scrimCard,
        isOpenPhase && styles.scrimOpen,
      ]
        .filter(Boolean)
        .join(' ')}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        tabIndex={-1}
        className={[
          styles.panel,
          styles[size],
          phone === 'card' && styles.card,
          isOpenPhase && styles.panelOpen,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {header ? (
          /* header supersedes the mobile-only title bar below — OverlayHeader
             itself has no internal breakpoint gating (see its own module
             CSS), so rendering it with no Dialog-level display-toggling
             className, as here, is what makes it show on both desktop and
             mobile. It carries its own close button, so the separate
             desktop-only .close button below is skipped entirely in this
             branch — never render both at once. */
          <OverlayHeader
            title={header}
            onClose={onClose}
            secondRow={secondRow}
            className={[styles.header, flush && styles.headerFlush].filter(Boolean).join(' ')}
            rowClassName={rowClassName}
            titleClassName={titleClassName}
          />
        ) : (
          <>
            {/* Mobile: shared OverlayHeader (title + close in one row, hidden
                on desktop via CSS — see .mobileHeader). secondRow is
                populated by a descendant's useOverlaySecondRow call, e.g. a
                plugin's own tab strip — see that hook's doc comment for why. */}
            {phone === 'sheet' && (
              <OverlayHeader
                title={title}
                onClose={onClose}
                secondRow={secondRow}
                className={styles.mobileHeader}
                rowClassName={rowClassName}
                titleClassName={titleClassName}
              />
            )}
            {/* Desktop: absolute close button (hidden on mobile via CSS).
                Plain `x`, matching the mobile OverlayHeader's own close icon
                above it (OverlayHeader.tsx) — a single consistent close
                affordance across breakpoints instead of desktop's own
                separate `circle-x` glyph (the previous choice here).
                Platform-wide: every `Dialog` consumer without a `header`
                gets this, not just the one it was requested against —
                `Dialog` has no per-instance override for its own close
                button. */}
            <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
              <Icon name="x" size="sm" aria-hidden={true} />
            </button>
          </>
        )}
        {/* The panel is a fixed-size box; only this region scrolls, so the
            panel never resizes with its content and the header/close button
            and footer (if present) stay pinned. */}
        <div className={[styles.content, flush ? styles.flush : ''].filter(Boolean).join(' ')}>
          <OverlaySecondRowContext.Provider value={setSecondRow}>
            {children}
          </OverlaySecondRowContext.Provider>
        </div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>,
    portalTarget,
  );
}
