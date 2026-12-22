'use client';

import type { KeyboardEvent } from 'react';
import { indexAfterKey } from '../../lib/arrows';
import { tabClass } from './look';
import { TabStrip } from './TabStrip';

export interface TabItem {
  label: string;
  value: string;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  'aria-label': string;
}

/**
 * Tabs — the parts of one page, of which one is shown. The caller holds which (`value`, `onChange`) and draws it; for tabs that are pages
 * with addresses, use `NavTabs`.
 *
 * They are one stop for Tab, at the chosen one. The arrow keys, Home and End move between them, and Enter or Space chooses, so that passing
 * over a tab does not load what is in it. Where they do not fit they scroll sideways, with the chosen one in view.
 */
export function Tabs({ items, value, onChange, 'aria-label': ariaLabel }: TabsProps) {
  const chosen = items.findIndex((item) => item.value === value);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = indexAfterKey(event, index, items.length);
    if (next === undefined) return;
    event.preventDefault();
    const tab = event.currentTarget.parentElement?.children[next];
    if (tab instanceof HTMLElement) tab.focus();
  };

  return (
    <TabStrip as="div" role="tablist" aria-label={ariaLabel} data-slot="tabs" chosen={value}>
      {items.map((item, index) => {
        const active = index === chosen;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active || (chosen === -1 && index === 0) ? 0 : -1}
            className={tabClass(active)}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {item.label}
          </button>
        );
      })}
    </TabStrip>
  );
}
