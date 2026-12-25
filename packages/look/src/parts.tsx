'use client';

import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useId } from 'react';

/** Parts of a page. **None has a word of its own:** what is said, a screen reader's part included, comes from the app. */

export function Button({
  kind,
  type = 'button',
  ...rest
}: { kind?: 'main' | 'danger' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className="k-button" data-kind={kind} {...rest} />;
}

/**
 * A label and its box. **It has no `name`,** so a browser that sends the form itself, before the page's script is ready, puts nothing that was typed in the address
 * or the request.
 */
export function Field({
  label,
  hint,
  ...box
}: { label: string; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'name' | 'id'>) {
  const id = useId();
  return (
    <div className="k-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="k-box"
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...box}
      />
      {hint ? <small id={`${id}-hint`}>{hint}</small> : null}
    </div>
  );
}

/** What went wrong, said aloud by a screen reader when it appears. It is always there, since some read out only what changes. */
export const Problem = ({ children }: { children: string | null }) => (
  <p role="alert" className="k-problem">
    {children}
  </p>
);

/** Something to know before going on. */
export const Notice = ({ children }: { children: ReactNode }) => (
  <div role="alert" className="k-notice">
    {children}
  </div>
);

type Options<T extends string> = readonly { readonly value: T; readonly label: string }[];

/** One of a few, side by side. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Options<T>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset className="k-choice">
      <legend className="k-hidden">{label}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={id}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

/** One of several, in the device's own menu. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Options<T>;
  onChange: (value: T) => void;
}) {
  return (
    <select
      className="k-select"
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
  );
}

/** A setting: what it is, what it does, and what changes it. */
export const Setting = ({
  name,
  about,
  children,
}: {
  name: string;
  about?: ReactNode;
  children?: ReactNode;
}) => (
  <div className="k-setting">
    <div>
      <strong>{name}</strong>
      {about ? <small>{about}</small> : null}
    </div>
    {children}
  </div>
);
