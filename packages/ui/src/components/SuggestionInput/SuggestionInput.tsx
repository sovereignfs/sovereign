'use client';

import { type ReactNode, useState } from 'react';
import { cn } from '../../lib/cn';
import { fieldBase, fieldBox, fieldText, fieldTouchText } from '../../lib/field';
import { optionClass, optionsListClass, optionsNoteClass, useOptions } from '../../lib/options';
import { menuSeparatorClass } from '../Menu/look';
import { Popover } from '../Popover/Popover';

export interface SuggestionOption {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Secondary text shown right-aligned on the row, e.g. "bought 4× recently". */
  meta?: string;
}

export interface SuggestionInputProps {
  value: string;
  onChange: (value: string) => void;
  options: SuggestionOption[];
  onSelect: (option: SuggestionOption) => void;
  placeholder?: string;
  'aria-label': string;
  id?: string;
  disabled?: boolean;
  /** Shown in place of the options list while a suggestion fetch is in flight. */
  loading?: boolean;
  /**
   * Label for a trailing, always-selectable row that commits the raw typed
   * text instead of a matched option — e.g. `(v) => \`Add "${v}" as a new item\`}`.
   * Shown whenever `value` is non-empty and `onCreate` is provided, even
   * when `options` is empty, so the input is never a dead end.
   */
  createLabel?: (value: string) => string;
  onCreate?: (value: string) => void;
  className?: string;
}

/**
 * SuggestionInput — a field with suggestions under it, for text that may be one of them or something new. The caller holds the text and gives
 * the `options` for it, from its server as a rule; with `createLabel` and `onCreate` a last row takes the text as it is.
 *
 * The arrow keys move through the suggestions, Enter chooses (the first, when none is marked), and Escape closes them. Looks as
 * shadcn/ui's `combobox`.
 */
export function SuggestionInput({
  value,
  onChange,
  options,
  onSelect,
  placeholder,
  'aria-label': ariaLabel,
  id,
  disabled = false,
  loading = false,
  createLabel,
  onCreate,
  className,
}: SuggestionInputProps) {
  const [focused, setFocused] = useState(false);

  const showCreateRow = Boolean(onCreate && createLabel && value.trim());
  const rowCount = options.length + (showCreateRow ? 1 : 0);
  const open = focused && (rowCount > 0 || loading);

  const choose = (index: number) => {
    const option = options[index];
    if (option) onSelect(option);
    else onCreate?.(value);
    close();
  };
  const { active, setActive, onKeyDown, listId, optionId, field } = useOptions({
    count: open && !loading ? rowCount : 0,
    choose,
    wraps: true,
    start: -1,
  });

  function close() {
    setFocused(false);
    setActive(-1);
  }

  const row = (index: number) => ({
    id: optionId(index),
    role: 'option',
    type: 'button' as const,
    tabIndex: -1,
    'aria-selected': index === active,
    onMouseMove: () => setActive(index),
    // Not on click: the field would lose focus first, and the list would be gone before the choice.
    onMouseDown: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      choose(index);
    },
  });

  const trigger = (
    <input
      id={id}
      type="text"
      role="combobox"
      aria-expanded={open}
      aria-controls={listId}
      {...field}
      aria-label={ariaLabel}
      data-slot="suggestion-input"
      className={cn(
        fieldBase,
        fieldBox,
        fieldTouchText,
        fieldText,
        'ui:h-control-md ui:rounded-md ui:px-3 ui:py-1 ui:leading-[1.5]',
        className,
      )}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => {
        onChange(e.target.value);
        // Typing again after a choice, or after Escape, asks again.
        setFocused(true);
        setActive(-1);
      }}
      onFocus={() => setFocused(true)}
      onKeyDown={onKeyDown}
    />
  );

  return (
    <Popover
      trigger={trigger}
      open={open}
      onClose={close}
      align="left"
      width="trigger"
      // A narrow field does not cut its options short.
      panelStyle={{ minWidth: 224 }}
      aria-label={`${ariaLabel} suggestions`}
    >
      {loading ? (
        <p role="status" className={cn('ui:m-0', optionsNoteClass)}>
          Loading…
        </p>
      ) : (
        <ul id={listId} role="listbox" aria-label={ariaLabel} className={optionsListClass}>
          {options.map((option, index) => (
            <li key={option.id} role="none">
              <button {...row(index)} className={optionClass(index === active)}>
                {option.icon && (
                  <span className="ui:flex ui:shrink-0 ui:items-center">{option.icon}</span>
                )}
                <span className="ui:min-w-0 ui:flex-1 ui:truncate">{option.label}</span>
                {option.meta && (
                  <span className="ui:shrink-0 ui:text-xs ui:text-muted-foreground">
                    {option.meta}
                  </span>
                )}
              </button>
            </li>
          ))}
          {showCreateRow && createLabel && (
            <li role="none">
              {options.length > 0 && <div className={menuSeparatorClass} />}
              <button
                {...row(options.length)}
                className={optionClass(active === options.length, true)}
              >
                <span className="ui:min-w-0 ui:truncate">{createLabel(value)}</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </Popover>
  );
}
