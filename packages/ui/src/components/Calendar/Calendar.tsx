'use client';

import { isSameDay } from './dateUtils';
import { MonthGrid } from './MonthGrid';

export interface CalendarProps {
  /** Selected date, or `null` for no selection. */
  value: Date | null;
  onChange: (date: Date) => void;
  /** Dates before this are disabled and unselectable. */
  minDate?: Date;
  /** Dates after this are disabled and unselectable. */
  maxDate?: Date;
  'aria-label'?: string;
  /** Focus goes to the chosen day, or today, as it appears: for a calendar the person has just opened. */
  focusOnMount?: boolean;
}

/**
 * Calendar — a month of days, of which one is chosen. Dates only, no times; for two dates use `DateRangePicker`, and for a field that opens
 * one, `DatePicker`.
 *
 * One day is its stop for Tab: the arrow keys go by day and week, Home and End to the ends of the week, Page Up and Page Down by month, and
 * Enter or Space chooses. The month shown follows. Looks as shadcn/ui's `calendar`.
 */
export function Calendar({
  value,
  onChange,
  minDate,
  maxDate,
  'aria-label': ariaLabel,
  focusOnMount,
}: CalendarProps) {
  return (
    <MonthGrid
      start={value ?? new Date()}
      minDate={minDate}
      maxDate={maxDate}
      aria-label={ariaLabel}
      stateOf={(date) => ({ chosen: value !== null && isSameDay(date, value) })}
      onPick={onChange}
      focusOnMount={focusOnMount}
    />
  );
}
