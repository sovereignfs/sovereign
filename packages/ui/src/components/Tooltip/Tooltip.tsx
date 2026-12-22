'use client';

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { cloneElement, isValidElement, type ReactElement, useId } from 'react';
import { useOverlayPortalTarget } from '../../overlay-shell';

export interface TooltipProps {
  content: string;
  children: ReactElement;
  /** Where it is while there is room; the other side otherwise. */
  side?: 'top' | 'bottom' | 'left' | 'right';
}

/**
 * Tooltip — a few words about a control, shown while the pointer rests on it or it has the keyboard's focus. The words describe the
 * control to a screen reader whether they are shown or not. A finger has no way to rest, so nothing anyone needs belongs in one.
 * Behaviour from Base UI, look from shadcn/ui's `tooltip`.
 */
export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  const id = useId();
  const portalTarget = useOverlayPortalTarget();
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger delay={300} render={<span className="ui:inline-flex" />}>
        {isValidElement<{ 'aria-describedby'?: string }>(children)
          ? cloneElement(children, { 'aria-describedby': id })
          : children}
        <span id={id} role="tooltip" hidden>
          {content}
        </span>
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal container={portalTarget}>
        <TooltipPrimitive.Positioner
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="ui:pointer-events-none ui:z-[140]"
        >
          <TooltipPrimitive.Popup
            data-slot="tooltip"
            // The hidden words above are the ones that are read.
            aria-hidden="true"
            className={
              'ui:w-fit ui:max-w-[20rem] ui:rounded-md ui:bg-foreground ui:px-3 ui:py-1 ui:font-sans ui:text-xs ui:leading-[1.4] ui:text-background ui:[overflow-wrap:anywhere] ' +
              'ui:origin-[var(--transform-origin)] ui:transition-[opacity,scale] ' +
              'ui:data-starting-style:opacity-0 ui:data-starting-style:scale-95 ui:data-ending-style:opacity-0 ui:data-ending-style:scale-95'
            }
          >
            {content}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
