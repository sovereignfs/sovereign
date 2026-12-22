'use client';

import { type ReactNode, useId } from 'react';
import { cn } from '../../lib/cn';
import { Button } from '../Button/Button';
import { buttonClass } from '../Button/variants';
import { Surface, surfaceCard, surfaceMove } from '../Dialog/Surface';

export interface ConfirmDialogProps {
  /** Whether the dialog is shown. */
  open: boolean;
  /** Called on Esc, backdrop click, or the Cancel button. */
  onClose: () => void;
  title: string;
  /** Accepts rich content (e.g. `Remove <strong>{name}</strong>?`), not just
   *  plain text. */
  message: ReactNode;
  /** Called when the confirm action is clicked. Does not close the dialog
   *  itself — pass `pending`/close it via `onClose` from the caller once the
   *  action settles, so an async action that fails can keep the dialog open
   *  to show `error`. */
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm action as a destructive (red) action. */
  destructive?: boolean;
  /** Disables both actions — pair with a `confirmLabel` reflecting the
   *  in-flight state (e.g. "Removing…") for an `onConfirm` that triggers an
   *  async action. */
  pending?: boolean;
  /** Optional inline error, shown between the message and the actions — e.g.
   *  a failed async `onConfirm` that keeps the dialog open to report it. */
  error?: ReactNode;
}

/**
 * ConfirmDialog — a question with two answers, as tall as its message, in the middle of the window on every screen. It is over anything
 * else that is open, so any overlay may ask one, and starts on the safe answer. From shadcn/ui's `alert-dialog`.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  message,
  onConfirm,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  pending = false,
  error,
}: ConfirmDialogProps) {
  const messageId = useId();
  return (
    <Surface
      open={open}
      onClose={onClose}
      layer="over"
      data-slot="confirm-dialog"
      aria-label={title}
      aria-describedby={messageId}
      backdropClassName="ui:inset-0"
      viewportClassName="ui:inset-0 ui:items-center ui:justify-center ui:p-4"
      className={cn(
        'ui:w-[24rem] ui:max-w-full ui:max-h-full ui:text-card-foreground',
        surfaceCard,
        surfaceMove,
      )}
    >
      <div className="ui:flex ui:min-h-0 ui:flex-col ui:gap-2 ui:overflow-y-auto ui:p-4">
        <h2 className="ui:m-0 ui:text-base ui:font-medium ui:text-foreground ui:[overflow-wrap:anywhere]">
          {title}
        </h2>
        <div
          id={messageId}
          className="ui:text-sm ui:text-muted-foreground ui:[overflow-wrap:anywhere]"
        >
          {message}
        </div>
        {error && (
          <p
            role="alert"
            className="ui:m-0 ui:rounded-sm ui:border ui:border-destructive-border ui:bg-destructive-surface ui:px-3 ui:py-2 ui:text-xs ui:text-destructive"
          >
            {error}
          </p>
        )}
      </div>
      <div
        data-overlay-focus
        className="ui:flex ui:shrink-0 ui:flex-wrap ui:justify-end ui:gap-2 ui:border-t ui:border-border ui:bg-tint ui:p-4"
      >
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          {cancelLabel}
        </Button>
        {destructive ? (
          <button
            type="button"
            data-slot="button"
            data-variant="destructive-solid"
            className={buttonClass({ variant: 'destructive-solid', size: 'md' })}
            onClick={onConfirm}
            disabled={pending}
          >
            {confirmLabel}
          </button>
        ) : (
          <Button onClick={onConfirm} disabled={pending}>
            {confirmLabel}
          </Button>
        )}
      </div>
    </Surface>
  );
}
