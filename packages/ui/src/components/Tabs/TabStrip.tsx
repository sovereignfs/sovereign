'use client';

import { type HTMLAttributes, type ReactNode, useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import styles from './TabStrip.module.css';

export interface TabStripProps extends HTMLAttributes<HTMLElement> {
  as: 'nav' | 'div';
  /** Which tab is the chosen one: when it changes, the strip scrolls to show it. */
  chosen: string | undefined;
  children: ReactNode;
}

/**
 * The line `Tabs` and `NavTabs` stand on. Where they do not fit it scrolls sideways, and the chosen tab is in view from the start, so that a
 * phone does not open on tabs none of which looks chosen.
 */
export function TabStrip({ as: Element, chosen, className, children, ...rest }: TabStripProps) {
  const ref = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const strip = ref.current;
    const tab = strip?.querySelector('[aria-selected="true"], [aria-current="page"]');
    if (!strip || !tab) return;
    const seen = strip.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    if (at.left >= seen.left && at.right <= seen.right) return;
    strip.scrollLeft += at.left + at.width / 2 - (seen.left + seen.width / 2);
  }, [chosen]);

  return (
    <Element
      ref={(element: HTMLElement | null) => {
        ref.current = element;
      }}
      className={cn('ui:flex ui:border-b ui:border-border', styles.strip, className)}
      {...rest}
    >
      {children}
    </Element>
  );
}
