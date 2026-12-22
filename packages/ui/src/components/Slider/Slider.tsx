'use client';

import { useId } from 'react';
import type { CSSProperties } from 'react';
import { cn } from '../../lib/cn';

export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Renders a visible label above the track. Omit and pass `aria-label`
   * instead for a standalone, unlabeled slider. */
  label?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  required?: boolean;
}

/**
 * The track and the thumb, once for each engine: a rule that named both would be dropped by either. WebKit has no part for the filled side,
 * so its track is a gradient that stops at `--slider-fill`.
 */
const sliderClass = [
  'ui:appearance-none ui:w-full ui:h-5 ui:pointer-coarse:h-touch ui:bg-transparent ui:cursor-pointer ui:rounded-sm',
  'ui:focus-visible:outline-2 ui:focus-visible:outline-offset-2 ui:focus-visible:outline-ring',
  'ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
  'ui:[&::-webkit-slider-runnable-track]:h-1 ui:[&::-webkit-slider-runnable-track]:rounded-full',
  'ui:[&::-webkit-slider-runnable-track]:[background:linear-gradient(to_right,var(--sv-color-accent)_var(--slider-fill),var(--sv-color-border-strong)_var(--slider-fill))]',
  'ui:[&::-webkit-slider-thumb]:appearance-none ui:[&::-webkit-slider-thumb]:size-4 ui:[&::-webkit-slider-thumb]:-mt-1.5',
  'ui:[&::-webkit-slider-thumb]:rounded-full ui:[&::-webkit-slider-thumb]:bg-primary ui:[&::-webkit-slider-thumb]:[box-shadow:var(--sv-shadow-control)]',
  'ui:[&::-moz-range-track]:h-1 ui:[&::-moz-range-track]:rounded-full ui:[&::-moz-range-track]:bg-input',
  'ui:[&::-moz-range-progress]:h-1 ui:[&::-moz-range-progress]:rounded-full ui:[&::-moz-range-progress]:bg-primary',
  'ui:[&::-moz-range-thumb]:size-4 ui:[&::-moz-range-thumb]:border-0 ui:[&::-moz-range-thumb]:rounded-full',
  'ui:[&::-moz-range-thumb]:bg-primary ui:[&::-moz-range-thumb]:[box-shadow:var(--sv-shadow-control)]',
].join(' ');

/**
 * Slider — single-thumb range input.
 *
 * A native `<input type="range">` under custom track/thumb styling — arrow
 * key (adjust by `step`), Home/End (jump to min/max), and touch-drag
 * support all come from the browser, nothing hand-rolled. Dual-thumb/range
 * selection is out of scope until a consumer needs it.
 */
export function Slider({
  value,
  onChange,
  min,
  max,
  step,
  label,
  disabled,
  id,
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  required,
}: SliderProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const share = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;

  return (
    <div data-slot="slider" className={cn('ui:flex ui:flex-col ui:gap-2', className)}>
      {label && (
        <label htmlFor={inputId} className="ui:text-sm ui:text-foreground">
          {label}
        </label>
      )}
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        required={required}
        aria-label={label ? undefined : ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        className={sliderClass}
        // To the middle of the thumb, which stops half its width from each end.
        style={{ '--slider-fill': `calc(8px + (100% - 16px) * ${String(share)})` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
