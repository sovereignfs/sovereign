'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import type { Link } from './commands';
import styles from './MarkdownEditor.module.css';

/**
 * A dialog's form is its own: nothing is sent anywhere, and a form of the app's round the editor, which React would tell of it
 * though the dialog is drawn elsewhere, does not hear of it.
 */
function keep(event: FormEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

/** The link the dialog is opened on; mounted only while it is open, so its fields start from what is there. */
export function LinkDialog({
  link,
  onApply,
  onClose,
}: {
  link: Link & { exists: boolean };
  /** An empty address takes the link off. */
  onApply: (href: string, title: string, text: string) => void;
  onClose: () => void;
}) {
  const [href, setHref] = useState(link.href);
  const [title, setTitle] = useState(link.title);
  const [text, setText] = useState('');
  const form = useId();
  const submit = (event: FormEvent) => {
    keep(event);
    onApply(href.trim(), title.trim(), text);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      aria-label="Link"
      title="Link"
      footer={
        <div className={styles.actions}>
          {link.exists && (
            <Button type="button" variant="ghost" onClick={() => onApply('', '', '')}>
              Remove link
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={form}>
            Apply
          </Button>
        </div>
      }
    >
      <form id={form} className={styles.form} onSubmit={submit}>
        <FormField label="Address" required>
          {(field) => (
            <Input {...field} value={href} onChange={(event) => setHref(event.target.value)} />
          )}
        </FormField>
        {link.from === link.to && (
          <FormField label="Text" hint="Left empty, the address is shown.">
            {(field) => (
              <Input {...field} value={text} onChange={(event) => setText(event.target.value)} />
            )}
          </FormField>
        )}
        <FormField label="Title" hint="Optional: shown on pointing at the link.">
          {(field) => (
            <Input {...field} value={title} onChange={(event) => setTitle(event.target.value)} />
          )}
        </FormField>
      </form>
    </Dialog>
  );
}

export function ImageDialog({
  onApply,
  onClose,
}: {
  onApply: (src: string, alt: string, title: string) => void;
  onClose: () => void;
}) {
  const [src, setSrc] = useState('');
  const [alt, setAlt] = useState('');
  const [title, setTitle] = useState('');
  const form = useId();
  const submit = (event: FormEvent) => {
    keep(event);
    if (src.trim()) onApply(src.trim(), alt.trim(), title.trim());
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      aria-label="Image"
      title="Image"
      footer={
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={form}>
            Insert
          </Button>
        </div>
      }
    >
      <form id={form} className={styles.form} onSubmit={submit}>
        <FormField label="Address" hint="As it is to be written in the text." required>
          {(field) => (
            <Input {...field} value={src} onChange={(event) => setSrc(event.target.value)} />
          )}
        </FormField>
        <FormField label="Description" hint="Read in place of the image.">
          {(field) => (
            <Input {...field} value={alt} onChange={(event) => setAlt(event.target.value)} />
          )}
        </FormField>
        <FormField label="Title" hint="Optional.">
          {(field) => (
            <Input {...field} value={title} onChange={(event) => setTitle(event.target.value)} />
          )}
        </FormField>
      </form>
    </Dialog>
  );
}
