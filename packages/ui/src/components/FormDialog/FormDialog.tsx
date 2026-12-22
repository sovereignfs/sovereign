'use client';

import type { FormEvent, ReactNode } from 'react';
import { Alert } from '../Alert/Alert';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import styles from './FormDialog.module.css';

export interface FormDialogProps {
  open: boolean;
  /** Called on Escape, a press outside, the close button and Cancel. */
  onClose: () => void;
  /** What it does, in a few words: "New list". Shown on every screen, and the dialog's accessible name. */
  title: string;
  /** A line under the title, when the title does not say enough. */
  description?: ReactNode;
  /** The fields, one under the other. The first has the focus when it opens. */
  children: ReactNode;
  /** Called when the form is sent, by the button or Enter. The page is not left. It does not close the dialog: do that when the work is
   *  done, so that a failure can be shown as `error`. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** A server action, or a function given the form's data, in place of `onSubmit`. */
  action?: (data: FormData) => void | Promise<void>;
  /** The main button's words, a verb: "Make the list". */
  submitLabel: string;
  cancelLabel?: string;
  /** Turns the main button off, while what is typed cannot be sent. */
  submitDisabled?: boolean;
  /** Turns both buttons off while it is being sent. Say so in `submitLabel` ("Saving…"). */
  pending?: boolean;
  /** Why it could not be done, above the buttons. */
  error?: ReactNode;
  /** One more button, away from the other two: "Remove link". */
  extraAction?: ReactNode;
  /** `sm` (default) for a field or two, `md` for more. */
  size?: 'sm' | 'md';
}

/**
 * FormDialog: a small dialog to fill in and send, such as _New list_ or _Rename_: a title, the fields, and Cancel beside the main button,
 * in the same places everywhere. It is as tall as what is in it, and the same box on a phone. The fields scroll when there are many, and
 * the title and the buttons stay. For a question with no fields use `ConfirmDialog`; for anything longer, a page or a `Dialog`.
 */
export function FormDialog({
  open,
  onClose,
  title,
  description,
  children,
  onSubmit,
  action,
  submitLabel,
  cancelLabel = 'Cancel',
  submitDisabled = false,
  pending = false,
  error,
  extraAction,
  size = 'sm',
}: FormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} aria-label={title} size={size} phone="card" flush>
      <form
        className={styles.form}
        {...(action ? { action } : {})}
        onSubmit={(event) => {
          // React sends it on through the tree and not the page: a form this dialog is opened from would be sent too.
          event.stopPropagation();
          if (!action) event.preventDefault();
          onSubmit?.(event);
        }}
      >
        <div className={styles.head}>
          <h2 className={styles.title}>{title}</h2>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        <div className={styles.fields} data-overlay-focus>
          {children}
          {error ? <Alert variant="error">{error}</Alert> : null}
        </div>
        <div className={styles.actions}>
          {extraAction ? <div className={styles.extra}>{extraAction}</div> : null}
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button type="submit" disabled={pending || submitDisabled}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
