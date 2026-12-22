'use client';

import { useState } from 'react';
import { isSameDay } from '../Calendar/dateUtils';
import { type DayState, MonthGrid } from '../Calendar/MonthGrid';
import { type Range, nightsBetween, nightsLabel, rangeOf } from './rangeUtils';

export interface RangeCalendarProps {
  /** The range chosen, or `null` for none. */
  value: Range | null;
  /** Called when a second date completes a range. */
  onChange: (range: Range) => void;
  /** Dates before this are disabled and unselectable. */
  minDate?: Date | undefined;
  /** Dates after this are disabled and unselectable. */
  maxDate?: Date | undefined;
  'aria-label'?: string;
  /** Focus goes to the first day of the range, or today, as it appears. */
  focusOnMount?: boolean;
}

/**
 * RangeCalendar — a month of days, of which two are chosen. **The first pick starts a range and the second ends it**, whichever is the
 * earlier; the days between are shaded as the pointer or focus moves, and the nights between are said. Escape drops a range that is half
 * chosen. The keys are `Calendar`'s. One day picked twice is a range of one day, with no nights.
 */
export function RangeCalendar({
  value,
  onChange,
  minDate,
  maxDate,
  'aria-label': ariaLabel,
  focusOnMount,
}: RangeCalendarProps) {
  /** The first date of a range being chosen. */
  const [first, setFirst] = useState<Date | null>(null);
  /** The date the pointer or focus is on while choosing, for the shading. */
  const [reached, setReached] = useState<Date | null>(null);
  const shown: Range | null = first ? rangeOf(first, reached ?? first) : value;
  const nights = shown ? nightsBetween(shown.start, shown.end) : null;

  const stateOf = (date: Date): DayState => {
    if (!shown) return { chosen: false };
    const isStart = isSameDay(date, shown.start);
    const isEnd = isSameDay(date, shown.end);
    if (isStart && isEnd) return { chosen: true };
    if (isStart) return { chosen: true, band: 'start' };
    if (isEnd) return { chosen: true, band: 'end' };
    const inside = nightsBetween(shown.start, date) > 0 && nightsBetween(date, shown.end) > 0;
    return { chosen: false, band: inside ? 'inside' : undefined };
  };

  return (
    <MonthGrid
      start={value?.start ?? new Date()}
      minDate={minDate}
      maxDate={maxDate}
      aria-label={ariaLabel}
      stateOf={stateOf}
      onPick={(date) => {
        if (!first) {
          setFirst(date);
          setReached(date);
          return;
        }
        setFirst(null);
        setReached(null);
        onChange(rangeOf(first, date));
      }}
      onReach={(date) => first && setReached(date)}
      // A dialog around this closes on Escape by itself.
      onEscape={() => {
        setFirst(null);
        setReached(null);
      }}
      focusOnMount={focusOnMount}
    >
      <p
        className="ui:m-0 ui:min-h-[1.5em] ui:text-center ui:text-sm ui:text-muted-foreground"
        role="status"
      >
        {first
          ? 'Now choose the last day.'
          : nights === null
            ? 'Choose the first day.'
            : nightsLabel(nights)}
      </p>
    </MonthGrid>
  );
}
