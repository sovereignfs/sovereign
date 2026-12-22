'use client';

import { type ReactNode, useState } from 'react';
import { useIsMobile } from '../../hooks';
import { cn } from '../../lib/cn';
import { pickerField } from '../../lib/field';
import { Drawer } from '../Drawer/Drawer';
import { Icon } from '../Icon/Icon';
import { Popover } from '../Popover/Popover';

/** The seven columns of the grid at the size a finger needs, and the room around them. */
const WIDTH = 320;

/**
 * The field of `DatePicker` and `DateRangePicker`: it says what is chosen, and opens a calendar under it, or in a drawer on a phone. Focus goes
 * to the calendar, and back to the field when it closes.
 */
export function DateField({
  words,
  placeholder,
  'aria-label': ariaLabel,
  disabled,
  children,
}: {
  words: string | null;
  placeholder: string;
  'aria-label': string;
  disabled: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const close = () => setOpen(false);

  const trigger = (
    <button
      type="button"
      data-slot="date-picker"
      className={pickerField}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={(event) => {
        // Safari gives a pressed button no focus, and there would be nothing to go back to.
        event.currentTarget.focus();
        setOpen(!open);
      }}
    >
      <span className="ui:flex ui:items-center ui:justify-between ui:gap-2">
        <span className={cn('ui:truncate', words === null && 'ui:text-muted-foreground')}>
          {words ?? placeholder}
        </span>
        <Icon name="calendar" size="sm" aria-hidden className="ui:text-muted-foreground" />
      </span>
    </button>
  );

  return isMobile ? (
    <>
      {trigger}
      <Drawer open={open} onClose={close} aria-label={ariaLabel}>
        <div className="ui:px-4 ui:pt-1 ui:pb-4">{children(close)}</div>
      </Drawer>
    </>
  ) : (
    <Popover
      trigger={trigger}
      open={open}
      onClose={close}
      aria-label={ariaLabel}
      align="left"
      width={WIDTH}
    >
      <div className="ui:p-3">{children(close)}</div>
    </Popover>
  );
}
