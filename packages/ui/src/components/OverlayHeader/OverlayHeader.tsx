import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Icon } from '../Icon/Icon';

export interface OverlayHeaderProps {
  /** Overlay title, shown between the optional back button and the trailing
   *  slots. Optional — some consumers (e.g. `Dialog`'s mobile bar) need the
   *  row's close button present even when no title applies. Accepts any
   *  `ReactNode`, not just a string — e.g. `Dialog`'s `header` prop passes
   *  arbitrary content through here (an icon next to text, etc.); the
   *  row's title slot still assumes single-line content sized like text
   *  (see the component's own doc comment for the line this doesn't cross). */
  title?: ReactNode;
  /** Always renders a close button; called on click. */
  onClose: () => void;
  /** When provided, renders a back-chevron button before the title (for
   *  hierarchical navigation within a single overlay — going back without
   *  fully closing it). Omit for a flat overlay that only ever closes. */
  onBack?: () => void;
  /** Trailing slot next to the close button — e.g. a "Save" action. */
  action?: ReactNode;
  /** A second row below the title row — e.g. a tab strip. */
  secondRow?: ReactNode;
  /** `bar` (default): a page's bar, with a line under it. `dialog`: on a wide screen, one block with the body under it, and a close button
   *  as near the corner as a dialog with no header has it. `dialog-bar`: the same surface as the dialog, and the line. On a phone each is
   *  the bar. */
  variant?: 'bar' | 'dialog' | 'dialog-bar';
  className?: string;
  /** Override the title row's own className (e.g. tighter padding to match
   *  a consumer's own compact header elsewhere in the same surface) — the
   *  row keeps its standard title/back/action/close layout, just restyled.
   *  For a genuinely different shape, don't use `OverlayHeader` at all (see
   *  this component's own doc comment). */
  rowClassName?: string;
  /** Override the title text's own className (e.g. a smaller font size to
   *  match a consumer's own compact header elsewhere in the same surface). */
  titleClassName?: string;
}

const BUTTON = cn(
  'ui:inline-flex ui:shrink-0 ui:items-center ui:justify-center ui:rounded-md ui:bg-transparent ui:cursor-pointer',
  'ui:hover:bg-muted ui:hover:text-foreground',
  'ui:focus-visible:outline-2 ui:focus-visible:-outline-offset-2 ui:focus-visible:outline-ring',
);

/**
 * OverlayHeader — the shared fixed secondary header for `Dialog`'s mobile
 * mode, `Sheet`, and `Drawer`: title + close (+ optional back button /
 * trailing action / tab-strip row). Not itself `position: sticky` or
 * `position: fixed` — it stays visually pinned because the consuming overlay
 * renders it as a non-scrolling flex sibling before its own scrollable
 * content region, the same technique `Dialog`'s `.mobileBar` already used
 * before this component existed to generalize it.
 *
 * Content that needs a fully custom header (e.g. an editable title, or
 * controls that aren't a simple title/back/action shape) should not use this
 * component — render its own header row instead; `Sheet`'s `title` prop is
 * optional specifically to leave that escape hatch open.
 */
export function OverlayHeader({
  title,
  onClose,
  onBack,
  action,
  secondRow,
  variant = 'bar',
  className,
  rowClassName,
  titleClassName,
}: OverlayHeaderProps) {
  const onDialog = variant !== 'bar';
  const block = variant === 'dialog';
  return (
    <div
      data-slot="overlay-header"
      className={cn(
        'ui:shrink-0 ui:border-border',
        onDialog ? 'ui:bg-transparent ui:phone:bg-background' : 'ui:bg-background',
        block ? 'ui:phone:border-b' : 'ui:border-b',
        className,
      )}
    >
      <div
        className={cn(
          'ui:flex ui:items-center ui:gap-2',
          block ? 'ui:py-2 ui:pr-2 ui:pl-4 ui:phone:px-4 ui:phone:py-3' : 'ui:px-4 ui:py-3',
          rowClassName,
        )}
      >
        {onBack && (
          // The buttons are a finger's size, and their margins take back what that adds around the picture.
          <button
            type="button"
            className={cn(BUTTON, 'ui:-ms-3 ui:-me-2 ui:size-touch ui:text-muted-foreground')}
            aria-label="Back"
            onClick={onBack}
          >
            <Icon name="chevron-left" size="md" aria-hidden />
          </button>
        )}
        <span
          className={cn(
            'ui:min-w-0 ui:flex-1 ui:truncate ui:text-foreground',
            block
              ? 'ui:text-base ui:font-medium ui:phone:text-xl ui:phone:font-semibold'
              : 'ui:text-xl ui:font-semibold',
            titleClassName,
          )}
        >
          {title}
        </span>
        {action && <div className="ui:shrink-0">{action}</div>}
        <button
          type="button"
          className={cn(
            BUTTON,
            block
              ? 'ui:size-control-sm ui:text-foreground ui:phone:-me-3.5 ui:phone:size-touch ui:phone:text-muted-foreground'
              : 'ui:-me-3.5 ui:size-touch ui:text-muted-foreground',
          )}
          aria-label="Close"
          onClick={onClose}
        >
          <Icon name="x" size="sm" aria-hidden />
        </button>
      </div>
      {secondRow && <div className="ui:px-2 ui:pb-2">{secondRow}</div>}
    </div>
  );
}
