'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  parseSidebarStored,
  type SidebarState,
  sidebarStateFor,
  sidebarStorageKey,
  type SidebarStored,
  toggleSidebarHidden,
  toggleSidebarRail,
} from './sidebar-state';

const EVENT = 'sv:sidebar';

/** The one name an app's choice is kept under: it holds on every page. */
const EVERY_PAGE = 'app';

/** What the browser would not store, so that the choice holds until the page is left. */
const unstored = new Map<string, string>();

/** The stored text, or null: a private window, blocked site data and a browser with no storage all read as nothing. */
function read(key: string): string | null {
  try {
    return unstored.get(key) ?? window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The same choice where the server can read it, so that a page load is drawn as it was left. It holds nothing of a person. */
function remember(key: string, value: string) {
  document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

function subscribe(changed: () => void) {
  window.addEventListener('storage', changed);
  window.addEventListener(EVENT, changed);
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener(EVENT, changed);
  };
}

export interface AppSidebarControl {
  /** How the sidebar is shown here. Always `hidden` on a phone, whose navigation is a drawer. */
  state: SidebarState;
  /** Whether there is a sidebar to show at this width (not on a phone). */
  available: boolean;
  /** The header's button: hides it, or shows it again as it was. */
  toggleHidden(): void;
  /** The sidebar's own button: full to a rail and back. */
  toggleRail(): void;
}

/**
 * How an app's sidebar is shown, on this device. It is one choice for the whole app, and only the two buttons change it: following a
 * row to another page never does. A change in another tab is followed.
 *
 * The choice is kept in the browser's storage and, for the server, in a cookie of the same name (`sv.sidebar.<appId>`). Given that
 * cookie's value (`cookie`), the first paint of a page load is right; without it the server draws the default, and the sidebar is
 * seen to change straight after.
 *
 * `_pageKind` is not used: the choice was kept for each kind of page, and the sidebar changed by itself on the way from one to another.
 */
export function useAppSidebar(
  appId: string,
  _pageKind?: string,
  fallback: SidebarState = 'full',
  cookie?: string,
): AppSidebarControl {
  const key = sidebarStorageKey(appId);
  const mobile = useIsMobile();
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key) ?? cookie ?? null,
    () => cookie ?? null,
  );
  const stored = useMemo(() => parseSidebarStored(raw), [raw]);

  // A choice made before there was a cookie, or in a browser that has lost it.
  useEffect(() => {
    if (raw && raw !== cookie) remember(key, raw);
  }, [key, raw, cookie]);

  const write = useCallback(
    (change: (now: SidebarStored) => SidebarStored) => {
      const { [EVERY_PAGE]: chosen } = change(parseSidebarStored(read(key) ?? cookie));
      const next = JSON.stringify({ [EVERY_PAGE]: chosen });
      try {
        window.localStorage.setItem(key, next);
        unstored.delete(key);
      } catch {
        unstored.set(key, next);
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key, cookie],
  );

  return {
    state: mobile ? 'hidden' : sidebarStateFor(EVERY_PAGE, stored, fallback),
    available: !mobile,
    toggleHidden: () => write((now) => toggleSidebarHidden(EVERY_PAGE, now, fallback)),
    toggleRail: () => write((now) => toggleSidebarRail(EVERY_PAGE, now, fallback)),
  };
}
