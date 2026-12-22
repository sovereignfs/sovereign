'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  optionClass,
  optionsListClass,
  optionsNoteClass,
  searchFieldClass,
  searchRowClass,
  useOptions,
} from '../../lib/options';
import { cn } from '../../lib/cn';
import { focusRingInside } from '../../lib/focus';
import { Surface, surfaceCard, surfaceMove, surfaceWindow } from '../Dialog/Surface';
import { Icon, type IconName } from '../Icon/Icon';
import { menuLabelClass } from '../Menu/look';

export interface CommandItem {
  id: string;
  label: string;
  onSelect: () => void;
  icon?: IconName;
  /** Section header this item is grouped under. */
  group?: string;
  /** Extra searchable text beyond the label (keywords, description). */
  keywords?: string;
}

export interface CommandProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
  placeholder?: string;
  'aria-label'?: string;
}

/** Case-insensitive substring match against label + keywords. Not a scored
 * fuzzy matcher — a real fuzzy-match algorithm is a meaningfully bigger
 * undertaking than this primitive needs until a consumer's command list
 * is large enough that substring filtering stops being good enough. */
function matches(item: CommandItem, query: string): boolean {
  if (!query) return true;
  const haystack = `${item.label} ${item.keywords ?? ''}`.toLowerCase();
  return haystack.includes(query.toLowerCase());
}

/**
 * Command — a palette of everything the app can do, opened by a key such as ⌘K: a search, and what matches it under it. The app listens for
 * the key and holds `open`.
 *
 * Typing narrows the list, the arrow keys move through it and Enter does what is marked. Escape closes it. From shadcn/ui's `command`, on
 * the surface `Dialog` stands on. Its top stays where it is while the list gets shorter under it.
 */
export function Command({
  open,
  onClose,
  items,
  placeholder = 'Type a command…',
  'aria-label': ariaLabel = 'Command palette',
}: CommandProps) {
  const [query, setQuery] = useState('');

  const matching = useMemo(() => items.filter((item) => matches(item, query)), [items, query]);

  // Group items in their original order, without moving an item's position
  // relative to its own group even if groups aren't contiguous in `items`.
  const groups = useMemo(() => {
    const order: (string | undefined)[] = [];
    const byGroup = new Map<string | undefined, CommandItem[]>();
    for (const item of matching) {
      let bucket = byGroup.get(item.group);
      if (!bucket) {
        bucket = [];
        order.push(item.group);
        byGroup.set(item.group, bucket);
      }
      bucket.push(item);
    }
    return order.map((group) => ({ group, items: byGroup.get(group) ?? [] }));
  }, [matching]);

  // As they are drawn, which is by group and may not be the order they came in: the arrow keys go down what is seen.
  const shown = groups.flatMap((group) => group.items);

  const choose = (index: number) => {
    const item = shown[index];
    if (!item) return;
    onClose();
    item.onSelect();
  };
  const { active, setActive, onKeyDown, listId, optionId, field } = useOptions({
    count: shown.length,
    choose,
  });

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
  }, [open, setActive]);

  return (
    <Surface
      open={open}
      onClose={onClose}
      aria-label={ariaLabel}
      data-slot="command"
      backdropClassName={surfaceWindow}
      viewportClassName={cn(
        surfaceWindow,
        'ui:items-start ui:justify-center ui:px-4 ui:pt-[15vh] ui:phone:pt-4',
      )}
      className={cn(surfaceCard, surfaceMove, 'ui:w-full ui:max-w-[32rem]')}
    >
      <div data-overlay-focus className={cn(searchRowClass, 'ui:phone:pe-0')}>
        <Icon name="search" size="sm" aria-hidden />
        <input
          type="text"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={listId}
          {...field}
          aria-label={placeholder}
          className={searchFieldClass}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {/* Escape is the way out, and a phone has none. */}
        <button
          type="button"
          aria-label="Close"
          className={cn(
            focusRingInside,
            'ui:not-phone:hidden ui:inline-flex ui:size-touch ui:shrink-0 ui:cursor-pointer ui:items-center ui:justify-center',
            'ui:rounded-2xl ui:border-0 ui:bg-transparent ui:p-0 ui:text-muted-foreground',
          )}
          onClick={onClose}
        >
          <Icon name="x" size="sm" aria-hidden />
        </button>
      </div>
      {shown.length === 0 && (
        <p className={cn('ui:m-0', optionsNoteClass)}>No matching commands.</p>
      )}
      <div
        id={listId}
        role="listbox"
        aria-label={ariaLabel}
        className={cn(
          optionsListClass,
          'ui:max-h-[min(50vh,360px)]',
          shown.length === 0 && 'ui:hidden',
        )}
      >
        {groups.map(({ group, items: groupItems }) => (
          <div key={group ?? ''} role={group ? 'group' : 'none'} aria-label={group}>
            {group && (
              <div aria-hidden className={menuLabelClass}>
                {group}
              </div>
            )}
            {groupItems.map((item) => {
              const index = shown.indexOf(item);
              return (
                <button
                  key={item.id}
                  id={optionId(index)}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === active}
                  className={optionClass(index === active)}
                  onMouseMove={() => setActive(index)}
                  onClick={() => choose(index)}
                >
                  {item.icon && (
                    <Icon
                      name={item.icon}
                      size="sm"
                      aria-hidden
                      className="ui:text-muted-foreground"
                    />
                  )}
                  <span className="ui:min-w-0 ui:truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </Surface>
  );
}
