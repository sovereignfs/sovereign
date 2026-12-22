'use client';

import { useId } from 'react';
import { cn } from '../../lib/cn';
import { choiceBox, choiceInput } from '../../lib/choice';

export interface RadioGroupItem {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  items: RadioGroupItem[];
  value: string;
  onChange: (value: string) => void;
  /** Groups the underlying native radios. Auto-generated when omitted —
   * only pass this to participate in a native, non-React form submission. */
  name?: string;
  /** Disables every item. Use `items[].disabled` to disable one. */
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  required?: boolean;
}

/**
 * RadioGroup — single-select list of options. From shadcn/ui's `radio-group`.
 *
 * Renders real `<input type="radio">` elements sharing one `name`, visually
 * hidden behind a custom circle (same technique as `Checkbox`). Keyboard
 * arrow-key navigation between options is native browser behavior for
 * grouped radio inputs — nothing to hand-roll here.
 */
export function RadioGroup({
  items,
  value,
  onChange,
  name,
  disabled,
  id,
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  required,
}: RadioGroupProps) {
  const generatedName = useId();
  const groupName = name ?? generatedName;

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      aria-required={required}
      data-slot="radio-group"
      className={cn('ui:flex ui:flex-col ui:gap-2', className)}
    >
      {items.map((item) => {
        const checked = item.value === value;
        const itemDisabled = disabled || item.disabled;
        const inputId = `${groupName}-${item.value}`;

        return (
          <label
            key={item.value}
            htmlFor={inputId}
            className={cn(
              'ui:inline-flex ui:items-center ui:gap-2',
              itemDisabled ? 'ui:opacity-50 ui:cursor-not-allowed' : 'ui:cursor-pointer',
            )}
          >
            <span className={cn(choiceBox(checked, ariaInvalid), 'ui:rounded-full')}>
              <input
                id={inputId}
                type="radio"
                name={groupName}
                value={item.value}
                checked={checked}
                disabled={itemDisabled}
                required={required}
                className={choiceInput}
                onChange={() => onChange(item.value)}
              />
              {checked && (
                <span className="ui:pointer-events-none ui:size-2 ui:rounded-full ui:bg-current" />
              )}
            </span>
            <span className="ui:text-sm ui:text-foreground ui:select-none">{item.label}</span>
          </label>
        );
      })}
    </div>
  );
}
