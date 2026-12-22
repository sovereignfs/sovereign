'use client';

import { useEffect, useState } from 'react';

// The canonical mobile breakpoint — matches the shell chrome and Dialog's own
// full-screen-sheet switch (`Dialog`'s `phone:` classes). A page whose own layout genuinely needs a different
// threshold may still hardcode its own value (e.g. a three-column layout that
// only needs to fork earlier than 768px) — this constant is the *default* every
// consumer should reach for first, so the platform's idea of "mobile" doesn't
// silently drift across components again.
export const MOBILE_BREAKPOINT_PX = 768;

/**
 * Whether the viewport is at or below the breakpoint, or `null` while it is not known: on the server, and in the client's first
 * render, which must match the server's. Internal (not re-exported from `hooks/index.ts`): a component that draws something
 * different on a phone uses it to send both forms while the width is unknown, one of them hidden by a media query at the same
 * breakpoint, so that the first paint is right before any script runs (`AppFrame`).
 */
export function useViewportIsMobile(breakpointPx: number = MOBILE_BREAKPOINT_PX): boolean | null {
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${breakpointPx}px)`);
    setIsMobile(mql.matches);
    function handleChange(e: MediaQueryListEvent) {
      setIsMobile(e.matches);
    }
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, [breakpointPx]);

  return isMobile;
}

/**
 * useIsMobile — whether the viewport is at or below the platform's mobile
 * breakpoint. SSR-safe: defaults to `false` (desktop) until the client mounts
 * and reads the real viewport, avoiding a hydration mismatch on first paint.
 */
export function useIsMobile(breakpointPx: number = MOBILE_BREAKPOINT_PX): boolean {
  return useViewportIsMobile(breakpointPx) ?? false;
}
