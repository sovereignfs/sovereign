'use client';

import { type ComponentProps, type Ref, useLayoutEffect, useRef } from 'react';

/** The blanks of a sentence. The sentence is a text of the app, which puts them in whatever order a language needs. */

/** A blank that is chosen: pressing it opens what to choose from. `label` says which it is, since a screen reader may come to it out of the sentence. */
export function Blank({
  label,
  value,
  empty,
  open,
  controls,
  ref,
  ...rest
}: {
  label: string;
  /** What stands in it, or `empty` while nothing does. */
  value: string | undefined;
  empty: string;
  open: boolean;
  controls: string;
  ref?: Ref<HTMLButtonElement>;
} & Omit<ComponentProps<'button'>, 'value' | 'type' | 'className'>) {
  return (
    <button
      ref={ref}
      type="button"
      className="k-blank"
      aria-label={`${label} ${value ?? empty}`}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      data-empty={value === undefined || undefined}
      {...rest}
    >
      {value ?? empty}
    </button>
  );
}

/** A blank that is typed in, as wide as what stands in it. `before` and `after` are the sign of a currency. */
export function BlankBox({
  label,
  value,
  before,
  after,
  ref,
  ...rest
}: {
  label: string;
  value: string;
  before?: string | undefined;
  after?: string | undefined;
  ref?: Ref<HTMLInputElement>;
} & Omit<ComponentProps<'input'>, 'value' | 'className' | 'name' | 'size'>) {
  return (
    <label className="k-blank" data-empty={value === '' || undefined}>
      {before ? <span aria-hidden="true">{before}</span> : null}
      <span className="k-fit">
        {/* Gives the box its width. */}
        <span aria-hidden="true">{value || rest.placeholder || '000'}</span>
        <input ref={ref} aria-label={label} autoComplete="off" size={1} value={value} {...rest} />
      </span>
      {after ? <span aria-hidden="true">{after}</span> : null}
    </label>
  );
}

/** A blank with one of several in it, chosen from the device's own menu. It is as wide as what is chosen, and not as the longest there is. */
export function BlankSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { readonly value: T; readonly label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <span className="k-blank k-choose">
      <span aria-hidden="true">{options.find((option) => option.value === value)?.label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** A page over the page. The browser keeps the keyboard inside, closes it with Escape, and goes back to what opened it. */
export function Sheet({
  label,
  onClose,
  ref,
  children,
}: {
  label: string;
  onClose: () => void;
  ref?: Ref<HTMLDialogElement>;
  children: React.ReactNode;
}) {
  const own = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = own.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Taken off the page while it is open: only a dialog that is closed gives the keyboard back.
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={(dialog) => {
        own.current = dialog;
        if (typeof ref === 'function') ref(dialog);
        else if (ref) ref.current = dialog;
      }}
      className="k-sheet"
      aria-label={label}
      onClose={(event) => {
        // One that is open again was only drawn anew.
        if (!event.currentTarget.open) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
