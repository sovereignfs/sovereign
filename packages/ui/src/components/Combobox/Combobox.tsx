'use client';

import { useMemo, useState } from 'react';
import { useIsMobile } from '../../hooks';
import { cn } from '../../lib/cn';
import { fieldBase, fieldBox, fieldTouchText } from '../../lib/field';
import {
  optionClass,
  optionsListClass,
  optionsNoteClass,
  searchFieldClass,
  searchRowClass,
  useOptions,
} from '../../lib/options';
import { menuTickClass } from '../Menu/look';
import { Drawer } from '../Drawer/Drawer';
import { Icon } from '../Icon/Icon';
import { Popover } from '../Popover/Popover';

export interface ComboboxOption {
  value: string;
  label: string;
}

export interface ComboboxProps {
  options: ComboboxOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  'aria-label': string;
  disabled?: boolean;
  className?: string;
}

function matches(option: ComboboxOption, query: string): boolean {
  if (!query) return true;
  return option.label.toLowerCase().includes(query.toLowerCase());
}

/** A ref of one identity, so that it runs when the field appears and not at each letter. The next frame: a drawer takes focus itself first. */
function focusWhenShown(element: HTMLInputElement | null) {
  if (element) requestAnimationFrame(() => element.focus({ preventScroll: true }));
}

/**
 * Combobox — one choice from a list long enough that typing beats scanning; for a short one use `Select`. The list opens under the field, and
 * in a drawer on a phone.
 *
 * It opens on what is chosen now, with focus in the search: typing narrows the list, the arrow keys move through it and Enter chooses.
 * Looks as shadcn/ui's `combobox`.
 */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyMessage = 'No matches.',
  'aria-label': ariaLabel,
  disabled = false,
  className,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const isMobile = useIsMobile();

  const selected = options.find((o) => o.value === value) ?? null;
  const filtered = useMemo(
    () => options.filter((option) => matches(option, query)),
    [options, query],
  );

  const choose = (index: number) => {
    const option = filtered[index];
    if (!option) return;
    onChange(option.value);
    setOpen(false);
  };
  const { active, setActive, onKeyDown, listId, optionId, field } = useOptions({
    count: filtered.length,
    choose,
  });

  const toggle = () => {
    if (!open) {
      setQuery('');
      setActive(Math.max(0, selected ? options.indexOf(selected) : 0));
    }
    setOpen(!open);
  };

  const trigger = (
    <button
      type="button"
      data-slot="combobox"
      className={cn(
        fieldBase,
        fieldBox,
        fieldTouchText,
        'ui:h-control-md ui:cursor-pointer ui:rounded-md ui:px-3 ui:py-1 ui:text-start',
        className,
      )}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-haspopup="listbox"
      aria-expanded={open}
      onClick={(event) => {
        // Safari gives a pressed button no focus, and there would be nothing to go back to.
        event.currentTarget.focus();
        toggle();
      }}
      onKeyDown={(event) => {
        if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
        event.preventDefault();
        toggle();
      }}
    >
      <span className="ui:flex ui:items-center ui:justify-between ui:gap-2">
        <span className={cn('ui:truncate', !selected && 'ui:text-muted-foreground')}>
          {selected ? selected.label : placeholder}
        </span>
        <Icon name="chevron-down" size="sm" aria-hidden className="ui:text-muted-foreground" />
      </span>
    </button>
  );

  const body = (
    <div className="ui:flex ui:max-h-[min(60vh,360px)] ui:flex-col">
      <div className={searchRowClass}>
        <Icon name="search" size="sm" aria-hidden />
        <input
          ref={focusWhenShown}
          type="text"
          role="combobox"
          aria-expanded={filtered.length > 0}
          aria-controls={listId}
          {...field}
          aria-label={searchPlaceholder}
          className={searchFieldClass}
          placeholder={searchPlaceholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {filtered.length === 0 && <p className={cn('ui:m-0', optionsNoteClass)}>{emptyMessage}</p>}
      <ul
        id={listId}
        role="listbox"
        aria-label={ariaLabel}
        className={cn(optionsListClass, filtered.length === 0 && 'ui:hidden')}
      >
        {filtered.map((option, index) => (
          <li key={option.value} role="none">
            <button
              id={optionId(index)}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={option.value === value}
              data-active={index === active || undefined}
              className={optionClass(index === active)}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(index)}
            >
              <span className="ui:min-w-0 ui:flex-1 ui:truncate">{option.label}</span>
              <span className={menuTickClass}>
                {option.value === value && <Icon name="check" size="sm" aria-hidden />}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <Drawer open={open} onClose={() => setOpen(false)} aria-label={ariaLabel}>
          {body}
        </Drawer>
      </>
    );
  }

  return (
    <Popover
      trigger={trigger}
      open={open}
      onClose={() => setOpen(false)}
      aria-label={ariaLabel}
      align="left"
      width="trigger"
      // A narrow field does not cut its options short.
      panelStyle={{ minWidth: 224 }}
    >
      {body}
    </Popover>
  );
}
