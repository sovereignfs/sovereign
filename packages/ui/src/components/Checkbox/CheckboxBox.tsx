'use client';

import type { InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { choiceBox, choiceInput } from '../../lib/choice';

/** The box of a `Checkbox` without its label, for one whose label is more than words, such as the terms with their links. */
export function CheckboxBox({
  checked,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'className'> & {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span
      className={cn(
        choiceBox(checked, rest['aria-invalid'] === true || rest['aria-invalid'] === 'true'),
        'ui:rounded-sm',
      )}
    >
      <input
        {...rest}
        type="checkbox"
        checked={checked}
        className={choiceInput}
        onChange={(e) => onChange(e.target.checked)}
      />
      {checked && (
        <svg
          className="ui:pointer-events-none ui:w-2.5 ui:h-2"
          viewBox="0 0 10 8"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M1 4l3 3 5-6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}
