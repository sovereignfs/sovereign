'use client';

import { formatDateShort } from '../Calendar/dateUtils';
import { DateField } from '../DatePicker/DateField';
import { RangeCalendar } from './RangeCalendar';
import { nightsBetween, nightsLabel, parseIso, toIso } from './rangeUtils';

/** A range of calendar dates as `YYYY-MM-DD`, in and out: no time, no zone. Either end is `null` for no choice yet. */
export interface DateRange {
  start: string | null;
  end: string | null;
}

export interface DateRangePickerProps {
  value: DateRange;
  /** Called with both ends once a range is complete; the earlier date is `start`. */
  onChange: (range: { start: string; end: string }) => void;
  /** `YYYY-MM-DD`: earlier dates are disabled. */
  min?: string | undefined;
  /** `YYYY-MM-DD`: later dates are disabled. */
  max?: string | undefined;
  placeholder?: string;
  'aria-label': string;
  disabled?: boolean;
}

/**
 * DateRangePicker — a field for two dates, such as an arrival and a departure. It says the range and the nights between
 * (`10 May 2026 – 12 May 2026 · 2 nights`) and opens a `RangeCalendar` as `DatePicker` opens its calendar; the second date closes it.
 *
 * **Dates in and out are `YYYY-MM-DD` strings**: the date a person means has no time or zone to be wrong in.
 */
export function DateRangePicker({
  value,
  onChange,
  min,
  max,
  placeholder = 'Select dates',
  'aria-label': ariaLabel,
  disabled = false,
}: DateRangePickerProps) {
  const start = parseIso(value.start);
  const end = parseIso(value.end);
  const range = start && end ? { start, end } : null;

  return (
    <DateField
      words={
        range &&
        `${formatDateShort(range.start)} – ${formatDateShort(range.end)} · ${nightsLabel(nightsBetween(range.start, range.end))}`
      }
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
    >
      {(close) => (
        <RangeCalendar
          focusOnMount
          value={range}
          onChange={(next) => {
            onChange({ start: toIso(next.start), end: toIso(next.end) });
            close();
          }}
          minDate={parseIso(min)}
          maxDate={parseIso(max)}
          aria-label={ariaLabel}
        />
      )}
    </DateField>
  );
}
