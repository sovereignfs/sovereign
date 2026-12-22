'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { SidebarCookie } from '../sidebar-cookie';
import { viewAt } from '../catalogue';

/** What the toolbar's window and the screen's say to each other. */
export const MOVED = 'playground:moved';
export interface ScreenWindow extends Window {
  playgroundGo?: ((address: string) => void) | undefined;
}

/**
 * Goes from screen to screen without loading the page again, as an app with a router does: a screen's links are plain ones, since a screen
 * is made of the design system alone. It takes the toolbar's word for where to go, and tells the toolbar where a link went.
 */
export function Navigator({
  sidebarCookie,
  children,
}: {
  sidebarCookie: string | undefined;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    const here: ScreenWindow = window;
    here.playgroundGo = (address) => router.replace(address);
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || link.target || link.origin !== window.location.origin || !viewAt(link)) return;
      event.preventDefault();
      router.push(link.pathname + link.search);
    };
    document.addEventListener('click', follow);
    return () => {
      document.removeEventListener('click', follow);
      here.playgroundGo = undefined;
    };
  }, [router]);

  useEffect(() => {
    if (window.parent !== window) window.parent.dispatchEvent(new Event(MOVED));
  }, [pathname, search]);

  return <SidebarCookie value={sidebarCookie}>{children}</SidebarCookie>;
}
