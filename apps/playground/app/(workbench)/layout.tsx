import type { ReactNode } from 'react';
import { Workbench } from '../../src/workbench/Workbench';

/** The workbench is the layout and not the page: a page is made again when its address changes, and would load the screen again. */
export default function WorkbenchLayout({ children }: { children: ReactNode }) {
  return <Workbench>{children}</Workbench>;
}
