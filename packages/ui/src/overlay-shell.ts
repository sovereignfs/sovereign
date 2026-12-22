'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import { lockBodyScroll, unlockBodyScroll } from './scroll-lock';

// Internal to the design system — not exported from `index.ts`. Shared by
// Dialog, Drawer, and Sheet, which independently implemented identical
// scrim/focus-trap/Escape/scroll-lock logic before this consolidation
// (RFC 0079, epic task 9.19). ConfirmDialog is deliberately not migrated
// here — it stays on the native `<dialog>` element, which already provides
// equivalent focus-trap/backdrop semantics more reliably for its use case.

export const OVERLAY_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Matches --sv-motion-duration-base (Dialog/Drawer/Sheet's own .module.css
// files) — kept as a plain JS constant rather than read from the CSS custom
// property so the unmount timer and the CSS transition duration can't
// silently drift apart at build time; change both together if this value
// ever changes. Single shared export (not one copy per component) so a
// future edit to one component's own local copy can't silently desync from
// the other two — previously hand-copied identically into all three files.
export const OVERLAY_MOTION_DURATION_MS = 250;

// A LIFO stack of currently-open overlay ids, used only to decide which
// overlay's Escape handler should act when more than one is open at once —
// e.g. a ConfirmDialog opened from inside a Dialog. Module-level, not React
// state: precedence is a synchronous fact resolved at keydown time, not
// something that needs to trigger a render. Every overlay that wants a say
// in Escape precedence registers here, including ConfirmDialog (native
// `<dialog>`, not built on `useOverlayKeyboardTrap` — see this file's own
// top comment) — it participates in this stack purely so a `Dialog`
// underneath it knows to defer, without adopting any of the other hooks.
let openOverlayIds: string[] = [];
let nextOverlayId = 0;

/** Call on open; returns an id to pass to `unregisterOpenOverlay`. */
export function registerOpenOverlay(): string {
  const id = `overlay-${nextOverlayId++}`;
  openOverlayIds.push(id);
  return id;
}

/** Call on close/unmount, with the id `registerOpenOverlay` returned. */
export function unregisterOpenOverlay(id: string): void {
  openOverlayIds = openOverlayIds.filter((existing) => existing !== id);
}

/** Whether `id` is the most-recently-registered still-open overlay. */
export function isTopmostOpenOverlay(id: string): boolean {
  return openOverlayIds.at(-1) === id;
}

// The Escape presses that already closed something. An overlay's listener can run after the one above it has closed and left the
// stack, in the same press, and would then find itself on top and close too.
const claimedEscapes = new WeakSet<Event>();

/** Whether this press of Escape is for the overlay `id`: it is on top, and nothing else has answered the press. Answering claims it. */
export function claimEscape(id: string | null, event: Event): boolean {
  if (claimedEscapes.has(event)) return false;
  if (id !== null && !isTopmostOpenOverlay(id)) return false;
  claimedEscapes.add(event);
  return true;
}

/** Puts an overlay on the stack while it is open. For one that has its own Escape handling (Base UI's), which asks `claimEscape`. */
export function useOverlayStack(open: boolean): RefObject<string | null> {
  const idRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const id = registerOpenOverlay();
    idRef.current = id;
    return () => {
      unregisterOpenOverlay(id);
      idRef.current = null;
    };
  }, [open]);
  return idRef;
}

// The shell's stable root id, set by the app that owns the shell — also the
// element `usePublishShellChromeHeight` writes its measured chrome heights
// onto. Duplicated as a literal there rather than imported: this package is
// framework-agnostic and never imports from an app.
const SHELL_ROOT_ID = 'sv-app-shell';

/**
 * The element an overlay surface renders into, instead of rendering in place.
 *
 * Every overlay panel here animates with a `transform`, and a transformed
 * element is the containing block for its `position: fixed` descendants —
 * so an overlay opened from inside another one (a `DatePicker`'s own Drawer
 * inside a form in a `Drawer`, a `ConfirmDialog`-shaped surface inside a
 * `Dialog`) resolved its "full viewport" scrim against the *outer panel*
 * instead, and was then clipped by that panel's `overflow: hidden`. The
 * nested surface rendered inside the one that opened it, dimming only it,
 * and leaving the real scrim above it belonging to the outer overlay — so
 * tapping what looked like the nested overlay's own backdrop dismissed the
 * outer one, discarding whatever the user had typed into it. Rendering into
 * a known-untransformed ancestor is what makes `position: fixed` mean the
 * viewport again, at any nesting depth.
 *
 * The target is the shell root, not `document.body`: `--sv-dialog-inset-left`
 * (the sidebar inset, set on that element by the shell's own CSS) and
 * `--sv-shell-footer-height` (written onto it by
 * `usePublishShellChromeHeight`) are *inherited* custom properties. Portaling
 * past them to `document.body` would silently fall back to their defaults —
 * the panel would start at the viewport edge under the platform sidebar, and
 * a Drawer would extend beneath the mobile footer nav. `document.body` is the
 * fallback for every host that has no shell root at all (Storybook, unit
 * tests, `apps/auth`), where neither property is set in the first place.
 *
 * Resolved in an effect rather than during render, so the first render —
 * including the server's — returns `null` for both and the portal only
 * mounts on the client. `createPortal` has no server renderer; gating it is
 * what keeps a route-driven overlay that mounts already-open (the runtime's
 * `@modal` slot) from throwing during SSR. Nothing is lost visually: an
 * overlay's entrance styles leave it at `opacity: 0` (or translated fully
 * off-screen) until the two-phase mount adds its open class a frame after
 * hydration anyway.
 */
export function useOverlayPortalTarget(): HTMLElement | null {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTarget(document.getElementById(SHELL_ROOT_ID) ?? document.body);
  }, []);
  return target;
}

/**
 * Locks document scroll for the whole mounted lifetime of an overlay
 * (including its exit animation), not just while `open` — so the background
 * can't scroll while the panel is still visibly sliding/fading away.
 * Ref-counted via `scroll-lock.ts` so nested overlays (e.g. a confirmation
 * dialog inside an overlay-shell plugin) don't release the lock while a
 * sibling is still open.
 */
export function useOverlayScrollLock(mounted: boolean): void {
  useEffect(() => {
    if (!mounted) return;
    lockBodyScroll();
    return unlockBodyScroll;
  }, [mounted]);
}

const MODAL_SELECTOR = '[aria-modal="true"], dialog[open]';

// Where each open overlay's focus goes back to, by its panel. An overlay opened from inside another one that then closes (a row in
// a drawer that opens a dialog) has nothing left to go back to, and takes the other's place instead.
const focusReturns = new WeakMap<HTMLElement, () => HTMLElement | null>();

/** Says where focus goes when what is in `panel` is gone: for an overlay that returns focus itself, as a menu does. */
export function setFocusReturn(panel: HTMLElement, returnTo: () => HTMLElement | null): void {
  focusReturns.set(panel, returnTo);
}

/** The nearest overlay `element` is in. */
function overlayAround(element: HTMLElement | null): HTMLElement | null {
  let at = element;
  while (at && !focusReturns.has(at)) at = at.parentElement;
  return at;
}

/** Whether focus is by now in a modal other than `panel`, and is not to be taken from it. */
function focusIsInAnotherModal(panel: HTMLElement | null): boolean {
  const holder = document.activeElement?.closest<HTMLElement>(MODAL_SELECTOR);
  return !!holder && holder !== panel && !(panel && holder.contains(panel));
}

// Where focus is about to go back to, from a panel that has just left the page. One that opens in the same moment finds focus nowhere,
// and takes this for what opened it.
let returningTo: HTMLElement | null = null;

/** Gives focus back from a floating panel that is not modal, once it is gone; not when a press or another overlay has taken it by then. */
export function returnFocus(panel: HTMLElement, target: HTMLElement | null): void {
  returningTo = target;
  queueMicrotask(() => {
    returningTo = null;
    // Still there: React runs an effect's end and start once more in development.
    if (panel.isConnected) return;
    const holder = document.activeElement;
    if (!holder || holder === document.body || panel.contains(holder)) target?.focus();
  });
}

/**
 * Captures the element focused before the overlay opened, moves focus into
 * the panel when `active` becomes true, and restores the original focus on
 * cleanup. Callers pass whichever prop should trigger the capture — `open`
 * for Dialog/Drawer, `mounted` for Sheet (which restores focus on unmount
 * rather than on the raw `open` transition) — each ANDed with their resolved
 * `useOverlayPortalTarget`, since the panel only exists in the DOM once the
 * portal has somewhere to mount into.
 *
 * Focus is not put back when it is by then in another overlay: one that closes as it opens another must not pull focus out from
 * under it.
 */
export function useOverlayFocusCapture(
  panelRef: RefObject<HTMLElement | null>,
  active: boolean,
): void {
  useEffect(() => {
    if (!active) return;
    const panel = panelRef.current;
    const focused = document.activeElement as HTMLElement | null;
    // Focus that is nowhere (Safari gives a pressed button none), or already in here (an `autoFocus`), says nothing of what opened it.
    const previous = focused === document.body || panel?.contains(focused) ? returningTo : focused;
    const outer = overlayAround(previous);
    const returnTo = (): HTMLElement | null =>
      previous?.isConnected ? previous : ((outer && focusReturns.get(outer)?.()) ?? null);
    if (panel) focusReturns.set(panel, returnTo);
    // A form's first field, and not the close button before it, where the overlay marks where its fields are.
    const first =
      panel
        ?.querySelector('[data-overlay-focus]')
        ?.querySelector<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR) ??
      panel?.querySelector<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR);
    (first ?? panel)?.focus();
    return () => {
      if (focusIsInAnotherModal(panel)) return;
      returnTo()?.focus();
    };
  }, [active, panelRef]);
}

/**
 * Escape-to-close plus a Tab focus trap cycling within the panel. Attached
 * at `document` level so no keyboard listener is needed on the overlay's own
 * element (which would trigger `jsx-a11y/no-noninteractive-element-interactions`).
 *
 * Registers with the module's open-overlay stack (see above) for the
 * lifetime of `open`, and only actually calls `onClose` on Escape when this
 * overlay is the topmost one. Without this, a Dialog whose descendant opens
 * its own nested overlay (a ConfirmDialog, another Dialog) would react to
 * every Escape press itself — closing the wrong, outer surface, and doing so
 * before the actually-topmost overlay (e.g. a native `<dialog>`, whose own
 * Escape handling is asynchronous per spec) gets a chance to process the key
 * itself. Registration is a separate effect keyed only on `open`, not on
 * `onClose`/`panelRef` — those change identity on unrelated re-renders, and
 * re-registering on every one of them would keep bumping this overlay to the
 * top of the stack, which is wrong when nothing about its open/closed state
 * actually changed.
 */
export function useOverlayKeyboardTrap(
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
): void {
  const overlayIdRef = useOverlayStack(open);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (!claimEscape(overlayIdRef.current, e)) return;
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = [...panel.querySelectorAll<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR)];
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) {
        e.preventDefault();
        return;
      }
      const active = document.activeElement;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, panelRef, overlayIdRef]);
}
