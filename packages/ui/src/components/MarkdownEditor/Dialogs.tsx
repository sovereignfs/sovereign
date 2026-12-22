'use client';

import { useState } from 'react';
import { Button } from '../Button/Button';
import { FormDialog } from '../FormDialog/FormDialog';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import type { Link } from './commands';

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
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Link"
      submitLabel="Apply"
      onSubmit={() => onApply(href.trim(), title.trim(), text)}
      extraAction={
        link.exists ? (
          <Button type="button" variant="ghost" onClick={() => onApply('', '', '')}>
            Remove link
          </Button>
        ) : null
      }
    >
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
    </FormDialog>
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
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Image"
      submitLabel="Insert"
      onSubmit={() => {
        if (src.trim()) onApply(src.trim(), alt.trim(), title.trim());
      }}
    >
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
    </FormDialog>
  );
}
