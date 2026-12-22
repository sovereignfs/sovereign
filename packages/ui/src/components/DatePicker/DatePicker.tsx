'use client';

import { Calendar } from '../Calendar/Calendar';
import { formatDateShort } from '../Calendar/dateUtils';
import { DateField } from './DateField';

export interface DatePickerProps {
  value: Date | null;
  onChange: (date: Date) => void;
  minDate?: Date;
  maxDate?: Date;
  placeholder?: string;
  'aria-label': string;
  disabled?: boolean;
}

/** DatePicker — a field for one date, which opens a `Calendar` under it, or in a drawer on a phone. Dates only, no times. */
export function DatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = 'Select date',
  'aria-label': ariaLabel,
  disabled = false,
}: DatePickerProps) {
  return (
    <DateField
      words={value && formatDateShort(value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
    >
      {(close) => (
        <Calendar
          focusOnMount
          value={value}
          onChange={(date) => {
            onChange(date);
            close();
          }}
          minDate={minDate}
          maxDate={maxDate}
          aria-label={ariaLabel}
        />
      )}
    </DateField>
  );
}
