'use client';

import { type KeyboardEvent, useEffect, useId, useState } from 'react';
import { cn } from './cn';
import { focusRingInside } from './focus';

/**
 * The options under a field that is typed in: which one the arrow keys are on, while focus stays in the field. `Combobox`, `Command` and
 * `SuggestionInput` share it. Base UI's combobox does the same for 12 KB more on every page with one, so this stays ours.
 */
export function useOptions({
  count,
  choose,
  wraps = false,
  start = 0,
}: {
  count: number;
  choose: (index: number) => void;
  /** Whether the last option is followed by the first. */
  wraps?: boolean;
  /** Where it starts: `-1` is on none. */
  start?: number;
}) {
  const listId = useId();
  const [active, setActive] = useState(start);
  const optionId = (index: number) => `${listId}-${String(index)}`;
  const activeId = active >= 0 && active < count ? optionId(active) : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    // Enter and the arrows are the input method's while it is composing a word.
    if (event.nativeEvent.isComposing || count === 0) return;
    if (event.key === 'ArrowDown') {
      setActive((at) => (at + 1 < count ? at + 1 : wraps ? 0 : count - 1));
    } else if (event.key === 'ArrowUp') {
      setActive((at) => (at > 0 ? at - 1 : wraps ? count - 1 : 0));
    } else if (event.key === 'Enter') {
      choose(Math.max(active, 0));
    } else {
      return;
    }
    event.preventDefault();
  };

  return {
    active,
    setActive,
    onKeyDown,
    listId,
    optionId,
    /** For the field, beside its `role`, `aria-expanded` and `aria-controls`. */
    field: {
      'aria-activedescendant': activeId,
      'aria-autocomplete': 'list',
      autoComplete: 'off',
    } as const,
  };
}

/** The search field at the top of a panel of options, and the row it stands in with its icon. */
export const searchRowClass =
  'ui:flex ui:shrink-0 ui:items-center ui:gap-2 ui:border-b ui:border-border ui:px-3 ui:text-muted-foreground';
export const searchFieldClass = [
  'ui:h-control-lg ui:w-full ui:min-w-0 ui:border-0 ui:bg-transparent ui:p-0 ui:font-sans ui:text-sm ui:text-foreground',
  // The one field of the panel, which has focus as long as it is open: the caret says so.
  'ui:outline-none ui:placeholder:text-muted-foreground ui:placeholder:opacity-100 ui:pointer-coarse:text-base',
].join(' ');

export const optionsListClass =
  'ui:m-0 ui:min-h-0 ui:list-none ui:overflow-y-auto ui:overscroll-contain ui:scroll-py-1 ui:p-1';

/** `quiet` is for the row that is not one of the options, such as what makes a new one. */
export const optionClass = (active: boolean, quiet = false): string =>
  cn(
    focusRingInside,
    'ui:flex ui:min-h-control-md ui:w-full ui:cursor-pointer ui:items-center ui:gap-2 ui:rounded-sm ui:border-0 ui:px-2 ui:py-1',
    'ui:font-sans ui:text-sm ui:leading-[1.25] ui:text-start ui:select-none',
    quiet ? 'ui:text-muted-foreground' : 'ui:text-foreground',
    active ? 'ui:bg-accent' : 'ui:bg-transparent',
  );

/** Said in place of the options: there are none, or they are on their way. */
export const optionsNoteClass =
  'ui:px-3 ui:py-6 ui:text-center ui:text-sm ui:text-muted-foreground';
