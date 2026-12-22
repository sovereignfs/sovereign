'use client';

import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { focusRingInside } from '../../lib/focus';
import { Icon } from '../Icon/Icon';
import {
  addDays,
  addMonths,
  formatDateLabel,
  formatMonthYear,
  formatWeekdayShort,
  getMonthGrid,
  isAfterDay,
  isBeforeDay,
  isSameDay,
  isSameMonth,
  isWithinRange,
  startOfMonth,
} from './dateUtils';

/** How a day is shown beyond being a day: an end of what is chosen, or between two ends. */
export interface DayState {
  chosen: boolean;
  /** Which way from the day the range goes on: shading joins it to its neighbours. */
  band?: 'start' | 'inside' | 'end' | undefined;
}

export interface MonthGridProps {
  /** The day it opens on. */
  start: Date;
  minDate?: Date | undefined;
  maxDate?: Date | undefined;
  'aria-label'?: string | undefined;
  stateOf: (date: Date) => DayState;
  onPick: (date: Date) => void;
  /** The pointer or focus is on another day. */
  onReach?: ((date: Date) => void) | undefined;
  onEscape?: (() => void) | undefined;
  /** Focus goes to the day it opens on, for a calendar that has just been opened. */
  focusOnMount?: boolean | undefined;
  children?: ReactNode;
}

// Any week does: the days' names are the same in all.
const WEEKDAYS = getMonthGrid(new Date(2026, 0, 1))[0] ?? [];

/** Where a key goes from a day, or `undefined` when it is not one of a calendar's. */
function dayAfterKey(key: string, from: Date): Date | undefined {
  switch (key) {
    case 'ArrowLeft':
      return addDays(from, -1);
    case 'ArrowRight':
      return addDays(from, 1);
    case 'ArrowUp':
      return addDays(from, -7);
    case 'ArrowDown':
      return addDays(from, 7);
    case 'Home':
      return addDays(from, -from.getDay());
    case 'End':
      return addDays(from, 6 - from.getDay());
    case 'PageUp':
      return addMonths(from, -1);
    case 'PageDown':
      return addMonths(from, 1);
    default:
      return undefined;
  }
}

const navClass = cn(
  focusRingInside,
  'ui:inline-flex ui:size-control-md ui:shrink-0 ui:cursor-pointer ui:items-center ui:justify-center ui:rounded-md ui:border-0',
  'ui:bg-transparent ui:p-0 ui:text-muted-foreground ui:hover:bg-accent ui:hover:text-foreground',
);

const bands = {
  start:
    'ui:[background:linear-gradient(to_right,transparent_50%,var(--sv-color-surface-sunken)_50%)]',
  inside: 'ui:bg-muted',
  end: 'ui:[background:linear-gradient(to_left,transparent_50%,var(--sv-color-surface-sunken)_50%)]',
};

/**
 * One month as a grid of days, for `Calendar` and `RangeCalendar`, which say what is chosen. One day is the grid's stop for Tab: the arrow
 * keys go by day and week, Home and End to the ends of the week, Page Up and Page Down by month, and Enter or Space picks. The month
 * shown follows. No key goes to a day outside `minDate` and `maxDate`. Looks as shadcn/ui's `calendar`.
 */
export function MonthGrid({
  start,
  minDate,
  maxDate,
  'aria-label': ariaLabel,
  stateOf,
  onPick,
  onReach,
  onEscape,
  focusOnMount = false,
  children,
}: MonthGridProps) {
  const allowed = (date: Date): Date =>
    minDate && isBeforeDay(date, minDate)
      ? minDate
      : maxDate && isAfterDay(date, maxDate)
        ? maxDate
        : date;

  const [stop, setStop] = useState(() => allowed(start));
  const [month, setMonth] = useState(() => startOfMonth(allowed(start)));
  const gridRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(focusOnMount);

  // The next frame: the grid has the month then, and what this is in has moved focus into itself.
  const focusStop = () =>
    requestAnimationFrame(() =>
      gridRef.current
        ?.querySelector<HTMLButtonElement>('[tabindex="0"]')
        ?.focus({ preventScroll: true }),
    );

  useEffect(() => {
    if (!focusOnOpen.current) return;
    const frame = focusStop();
    return () => cancelAnimationFrame(frame);
  }, []);

  /** By the buttons over the grid: focus stays on the button, and Tab still finds a day in the month that is shown. */
  const turn = (count: number) => {
    const next = addMonths(month, count);
    setMonth(next);
    const last = addDays(addMonths(next, 1), -1).getDate();
    setStop(allowed(new Date(next.getFullYear(), next.getMonth(), Math.min(stop.getDate(), last))));
  };

  const pick = (date: Date) => {
    if (!isWithinRange(date, minDate, maxDate)) return;
    setStop(date);
    onPick(date);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(stop);
      return;
    }
    if (event.key === 'Escape') {
      onEscape?.();
      return;
    }
    const next = dayAfterKey(event.key, stop);
    if (!next) return;
    event.preventDefault();
    const day = allowed(next);
    setStop(day);
    setMonth(startOfMonth(day));
    onReach?.(day);
    focusStop();
  };

  const today = new Date();

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-slot="calendar"
      className="ui:flex ui:min-w-64 ui:flex-col ui:gap-3 ui:font-sans"
    >
      <div className="ui:flex ui:items-center ui:justify-between ui:gap-2">
        <button
          type="button"
          className={navClass}
          aria-label="Previous month"
          onClick={() => turn(-1)}
        >
          <Icon name="chevron-left" size="sm" aria-hidden />
        </button>
        <span aria-live="polite" className="ui:text-sm ui:font-medium ui:text-foreground">
          {formatMonthYear(month)}
        </span>
        <button type="button" className={navClass} aria-label="Next month" onClick={() => turn(1)}>
          <Icon name="chevron-right" size="sm" aria-hidden />
        </button>
      </div>

      <div
        ref={gridRef}
        role="grid"
        aria-label={formatMonthYear(month)}
        className="ui:flex ui:flex-col ui:gap-1"
        onKeyDown={onKeyDown}
        // The keys come from the day that has focus; the grid itself is no stop.
        tabIndex={-1}
      >
        <div role="row" className="ui:grid ui:grid-cols-7">
          {WEEKDAYS.map((day) => (
            <span
              key={day.getDay()}
              role="columnheader"
              className="ui:flex ui:h-6 ui:items-center ui:justify-center ui:text-xs ui:text-muted-foreground"
              aria-hidden
            >
              {formatWeekdayShort(day)}
            </span>
          ))}
        </div>
        {getMonthGrid(month).map((week) => (
          <div role="row" className="ui:grid ui:grid-cols-7" key={week[0]?.toISOString()}>
            {week.map((date) => {
              const { chosen, band } = stateOf(date);
              const isToday = isSameDay(date, today);
              const disabled = !isWithinRange(date, minDate, maxDate);
              return (
                <div
                  role="gridcell"
                  aria-selected={chosen || band === 'inside'}
                  data-band={band}
                  className={cn('ui:relative', band && bands[band])}
                  key={date.toISOString()}
                >
                  <button
                    type="button"
                    tabIndex={isSameDay(date, stop) ? 0 : -1}
                    disabled={disabled}
                    aria-current={isToday ? 'date' : undefined}
                    aria-label={formatDateLabel(date)}
                    aria-pressed={chosen}
                    className={cn(
                      focusRingInside,
                      'ui:flex ui:min-h-control-md ui:w-full ui:cursor-pointer ui:items-center ui:justify-center ui:rounded-md ui:border-0 ui:p-0',
                      'ui:font-sans ui:text-sm ui:disabled:cursor-not-allowed',
                      isToday && 'ui:font-semibold',
                      isToday &&
                        !chosen &&
                        'ui:[box-shadow:inset_0_0_0_1px_var(--sv-color-border-strong)]',
                      chosen
                        ? 'ui:bg-primary ui:text-primary-foreground ui:hover:not-disabled:bg-primary-hover'
                        : cn(
                            'ui:bg-transparent ui:hover:not-disabled:bg-accent ui:disabled:text-subtle-foreground',
                            isSameMonth(date, month)
                              ? 'ui:text-foreground'
                              : 'ui:text-muted-foreground',
                          ),
                    )}
                    onClick={() => pick(date)}
                    onFocus={() => {
                      setStop(date);
                      onReach?.(date);
                    }}
                    onMouseEnter={() => !disabled && onReach?.(date)}
                  >
                    {date.getDate()}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}
