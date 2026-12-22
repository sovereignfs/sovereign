'use client';

import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/cn';
import {
  claimEscape,
  GiveFocusBack,
  OVERLAY_FOCUSABLE_SELECTOR,
  useOverlayStack,
} from '../../overlay-shell';

export interface PopoverProps {
  /** The element that opens the popover — rendered as-is; caller wires its onClick. */
  trigger: ReactElement;
  open: boolean;
  onClose: () => void;
  /**
   * Which edge of the trigger the panel aligns to: `'right'` opens it leftwards from the trigger, `'left'` rightwards.
   * `'auto'` is `'right'` where the panel fits on that side and the other side where it does not, counting as room only
   * what is visible: the viewport, less whatever a scrolling ancestor would clip (a trigger at the left of a page beside
   * a sidebar has none to its left, though the viewport has). Default: 'right'.
   */
  align?: 'left' | 'right' | 'auto';
  /** Panel width in px, or `'trigger'` to match the trigger element's own
   *  rendered width exactly (e.g. a dropdown under a full-width form field,
   *  where a fixed pixel width would either overflow or leave a gap
   *  depending on viewport size). Default: 288. */
  width?: number | 'trigger';
  /**
   * Inline style overrides for the panel, merged after `width`. Escape hatch
   * for callers that need to override the panel's own chrome (e.g. no
   * rounded corners for a compact swatch picker) — inline styles always win
   * regardless of CSS module load order, unlike passing an extra className.
   */
  panelStyle?: CSSProperties;
  /**
   * Class applied to the popover's own wrapper around `trigger` — the
   * element that participates in the caller's layout.
   *
   * Mostly needed for flex sizing: the wrapper is an `inline-flex` box with
   * the default `min-width: auto`, which pins it to the trigger's content
   * width. Inside a flex row that has to shrink, that stops a truncatable
   * trigger from ever giving up space, and pushes its siblings out of the
   * container instead. Pass a class setting `min-width: 0` there.
   */
  className?: string;
  'aria-label': string;
  children: ReactNode;
}

/** Between the trigger and the panel, and between the panel and the window's edge. */
const GAP = 4;
const EDGE = 8;
/** Over the trigger when there is no room under it, and never beside it. */
const AVOID = { side: 'flip', align: 'shift', fallbackAxisSide: 'none' } as const;

/** The part of the window in which something beside `element` is seen: less what every ancestor that scrolls or clips leaves out. */
function visibleSpan(element: HTMLElement): { left: number; right: number } {
  let left = 0;
  let right = window.innerWidth;
  for (
    let ancestor = element.parentElement;
    ancestor && ancestor !== document.documentElement;
    ancestor = ancestor.parentElement
  ) {
    const overflow = window.getComputedStyle(ancestor).overflowX;
    if (overflow === 'visible' || overflow === '') continue;
    const rect = ancestor.getBoundingClientRect();
    left = Math.max(left, rect.left);
    right = Math.min(right, rect.right);
  }
  return { left, right };
}

/** For `align="auto"`: right while the panel fits between the trigger's right edge and the left of what is seen, else where there is room. */
function roomierSide(trigger: HTMLElement, width: number): 'left' | 'right' {
  const rect = trigger.getBoundingClientRect();
  // Not laid out: there is nothing to go by.
  if (rect.width === 0) return 'right';
  const seen = visibleSpan(trigger);
  if (rect.right - width >= seen.left + EDGE) return 'right';
  const fitsLeft = rect.left + width <= seen.right - EDGE;
  return fitsLeft || seen.right - rect.left > rect.right - seen.left ? 'left' : 'right';
}

const inside = (container: HTMLElement | null, target: EventTarget | null | undefined) =>
  target instanceof Node && !!container?.contains(target);

/**
 * Popover — a panel beside its trigger: under it, or over it where there is more room, and never past the window's edge. One too tall for
 * either side scrolls.
 *
 * A press outside it and Escape call `onClose`; with something else open from it, that closes first. It is not modal and takes no focus,
 * since what opens it may be a field that is being typed in: Tab goes on into it, and focus left in it goes back to the trigger when it
 * closes. Behaviour from Base UI, look from shadcn/ui's `popover`.
 */
export function Popover({
  trigger,
  open,
  onClose,
  align = 'right',
  width = 288,
  panelStyle,
  className,
  'aria-label': ariaLabel,
  children,
}: PopoverProps) {
  // Held as state, so that a popover that is open from the start is drawn as soon as there is somewhere to draw it.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const overlayId = useOverlayStack(open);
  const [autoSide, setAutoSide] = useState<'left' | 'right'>('right');
  const side = align === 'auto' ? autoSide : align;

  useLayoutEffect(() => {
    if (!open || align !== 'auto' || !container) return;
    setAutoSide(width === 'trigger' ? 'right' : roomierSide(container, width));
  }, [open, align, width, container]);

  return (
    <div ref={setContainer} className={cn('ui:relative ui:inline-flex', className)}>
      {trigger}
      <PopoverPrimitive.Root
        open={open && container !== null}
        onOpenChange={(next, details) => {
          if (next) return;
          const { event, reason } = details;
          // The trigger opens and closes the panel itself, and focus may leave it: only a press outside and Escape are ways out.
          const stays =
            reason === 'escape-key'
              ? !claimEscape(overlayId.current, event)
              : reason !== 'outside-press' || inside(container, event.target);
          if (stays) {
            details.cancel();
            return;
          }
          onClose();
        }}
      >
        {/* In its own place in the page, so that Tab goes from the trigger into it; `fixed`, so that nothing that scrolls cuts it off. */}
        <PopoverPrimitive.Portal container={container}>
          <PopoverPrimitive.Positioner
            anchor={container}
            positionMethod="fixed"
            align={side === 'left' ? 'start' : 'end'}
            sideOffset={GAP}
            collisionPadding={EDGE}
            collisionAvoidance={AVOID}
            className="ui:z-[60] ui:outline-none"
          >
            <PopoverPrimitive.Popup
              ref={popupRef}
              data-slot="popover"
              aria-label={ariaLabel}
              aria-modal={false}
              initialFocus={false}
              finalFocus={false}
              className={
                'ui:max-h-[var(--available-height)] ui:overflow-x-hidden ui:overflow-y-auto ' +
                'ui:rounded-xl ui:border ui:border-border ui:bg-popover ui:text-popover-foreground ui:[box-shadow:var(--sv-shadow-popover)] ' +
                'ui:origin-[var(--transform-origin)] ui:outline-none ui:transition-[opacity,scale] ' +
                'ui:data-starting-style:opacity-0 ui:data-starting-style:scale-95'
              }
              style={{ width: width === 'trigger' ? 'var(--anchor-width)' : width, ...panelStyle }}
            >
              <GiveFocusBack
                panelRef={popupRef}
                opener={() =>
                  container?.querySelector<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR) ?? null
                }
              />
              {children}
            </PopoverPrimitive.Popup>
          </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </div>
  );
}
