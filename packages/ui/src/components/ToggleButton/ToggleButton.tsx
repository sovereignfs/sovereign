'use client';

import type { ButtonHTMLAttributes, Ref } from 'react';
import { buttonClass } from '../Button/variants';

export interface ToggleButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-pressed' | 'type'
> {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  /** `secondary` has a border; `ghost` is for a toolbar. */
  variant?: 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  /** Only an icon: a square. Give it an `aria-label`. */
  iconOnly?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** What a button is drawn like while it is on. */
export const pressedLook =
  'ui:aria-pressed:border-primary ui:aria-pressed:bg-muted ui:aria-pressed:hover:not-disabled:bg-muted-pressed';

/**
 * ToggleButton — a button that stays pressed: a star, bold in a toolbar, a filter. From shadcn/ui's `toggle`.
 *
 * Its words say what is on, and stay the same either way: a screen reader says "pressed" itself. For a setting, use `Toggle`; for one of a
 * few, `SegmentedControl`; for any number of a few, `ToggleButtonGroup`.
 */
export function ToggleButton({
  pressed,
  onPressedChange,
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  className,
  onClick,
  ...rest
}: ToggleButtonProps) {
  return (
    <button
      {...rest}
      type="button"
      data-slot="toggle-button"
      data-size={size}
      aria-pressed={pressed}
      className={buttonClass(
        { variant, size, iconOnly },
        [pressedLook, className].filter(Boolean).join(' '),
      )}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onPressedChange(!pressed);
      }}
    />
  );
}
