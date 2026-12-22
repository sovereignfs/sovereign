'use client';

import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Collapsible } from '../Collapsible/Collapsible';

export interface AccordionItem {
  id: string;
  trigger: ReactNode;
  content: ReactNode;
}

export interface AccordionProps {
  items: AccordionItem[];
  /** `single` closes other sections when one opens. `multiple` allows any
   * number of sections open at once. */
  type: 'single' | 'multiple';
  openIds: string[];
  onOpenIdsChange: (openIds: string[]) => void;
  className?: string;
}

/**
 * Accordion — sections one under the other, each a heading that shows and hides what is under it. The caller holds which are open. Each
 * heading is a stop for Tab. Looks as shadcn/ui's `accordion`.
 */
export function Accordion({ items, type, openIds, onOpenIdsChange, className }: AccordionProps) {
  function handleOpenChange(id: string, open: boolean) {
    if (type === 'single') {
      onOpenIdsChange(open ? [id] : []);
      return;
    }
    onOpenIdsChange(open ? [...openIds, id] : openIds.filter((openId) => openId !== id));
  }

  return (
    <div data-slot="accordion" className={cn('ui:border-t ui:border-border', className)}>
      {items.map((item) => (
        <Collapsible
          key={item.id}
          id={item.id}
          trigger={item.trigger}
          open={openIds.includes(item.id)}
          onOpenChange={(open) => handleOpenChange(item.id, open)}
        >
          {item.content}
        </Collapsible>
      ))}
    </div>
  );
}
