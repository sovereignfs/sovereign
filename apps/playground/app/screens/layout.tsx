import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Navigator } from '../../src/workbench/Navigator';

/** The sidebar as it was left, so that a page load is drawn right the first time (`AppFrame`'s `sidebarCookie`). */
export default async function ScreensLayout({ children }: { children: ReactNode }) {
  const sidebar = (await cookies()).get('sv.sidebar.playground')?.value;
  return <Navigator sidebarCookie={sidebar}>{children}</Navigator>;
}
