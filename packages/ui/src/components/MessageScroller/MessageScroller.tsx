'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode, UIEvent } from 'react';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';
import { thinScrollbar } from '../../lib/scrollbar';

export interface MessageScrollerProps {
  children: ReactNode;
  className?: string;
}

const NEAR_BOTTOM_THRESHOLD_PX = 80;

/**
 * MessageScroller — auto-scrolling chat container.
 *
 * Scrolls to the newest message automatically, but only while the user is
 * already near the bottom. If they've scrolled up to read history, new
 * content does not yank them back down — a "New messages" button appears
 * instead, matching the pattern every chat product (Slack, Discord,
 * ChatGPT) already uses.
 *
 * A short conversation is bottom-anchored, not left floating at the top of
 * the container with empty space below it — a leading flex-grow spacer
 * absorbs the leftover space and collapses to nothing once messages
 * overflow. Deliberately not `justify-content: flex-end` on the scroll
 * container itself: Chromium miscomputes `scrollHeight` as equal to
 * `clientHeight` for an overflowing flex-end-packed column, which makes the
 * container look fully scrolled to the bottom and permanently hides the
 * start of a long conversation (confirmed live before choosing this
 * approach). The spacer keeps `justify-content` at its default, so overflow
 * scrolling is unaffected.
 */
export function MessageScroller({ children, className }: MessageScrollerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // A ref, not state: reading the user's scroll position must not itself
  // retrigger the auto-scroll effect below, or scrolling back near the
  // bottom manually would immediately snap the container the rest of the
  // way — fighting the user's own scroll input.
  const isNearBottomRef = useRef(true);
  const [hasNewMessages, setHasNewMessages] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setHasNewMessages(false);
    } else {
      setHasNewMessages(true);
    }
  }, [children]);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < NEAR_BOTTOM_THRESHOLD_PX;
    if (isNearBottomRef.current) {
      setHasNewMessages(false);
    }
  }

  function scrollToBottom() {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isNearBottomRef.current = true;
    setHasNewMessages(false);
  }

  return (
    <div data-slot="message-scroller" className={cn('ui:relative ui:h-full ui:min-h-0', className)}>
      <div
        data-slot="message-list"
        className={cn(
          'ui:flex ui:h-full ui:flex-col ui:gap-3 ui:overflow-y-auto ui:overscroll-contain ui:p-3',
          thinScrollbar,
        )}
        ref={containerRef}
        onScroll={handleScroll}
      >
        <div className="ui:min-h-0 ui:flex-[1_0_0%]" aria-hidden="true" />
        {children}
      </div>
      {hasNewMessages && (
        <button
          type="button"
          className={cn(
            focusRing,
            'ui:absolute ui:bottom-3 ui:left-1/2 ui:min-h-control-sm ui:cursor-pointer ui:rounded-full ui:border ui:border-border ui:bg-card ui:px-3',
            'ui:font-sans ui:text-caption ui:font-medium ui:whitespace-nowrap ui:text-foreground ui:hover:bg-accent',
            'ui:[transform:translateX(-50%)] ui:[box-shadow:var(--sv-shadow-popover)]',
          )}
          onClick={scrollToBottom}
        >
          New messages ↓
        </button>
      )}
    </div>
  );
}
