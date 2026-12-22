import { cn } from './cn';

/**
 * What `Input`, `Textarea` and `Select` share, so that no field is drawn a little differently from the one beside it. Under a finger the
 * text is 16px: iOS Safari zooms the page into any field with smaller text, and the page may be zoomed by hand, so the size is the one way
 * to stop it.
 */
export const fieldBase = [
  'ui:block ui:w-full ui:min-w-0 ui:bg-background ui:font-sans ui:text-sm ui:text-foreground',
  'ui:transition-[border-color,box-shadow] ui:focus-visible:outline-none',
  'ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
].join(' ');

/** The box around it. */
export const fieldBox = [
  'ui:border ui:border-input ui:aria-invalid:border-destructive ui:focus-visible:border-primary',
  'ui:focus-visible:[box-shadow:0_0_0_2px_var(--sv-color-focus-ring)]',
].join(' ');

export const fieldTouchText = 'ui:pointer-coarse:text-base';

/** For a field with text in it: the example it shows when empty, and how it looks when it may only be read. */
export const fieldText = [
  'ui:placeholder:text-muted-foreground ui:placeholder:opacity-100',
  'ui:read-only:bg-muted ui:read-only:text-muted-foreground ui:read-only:border-border ui:read-only:cursor-default',
].join(' ');

/** A button that looks like a field and opens what fills it in: `Combobox` and the date pickers. */
export const pickerField = cn(
  fieldBase,
  fieldBox,
  fieldTouchText,
  'ui:h-control-md ui:cursor-pointer ui:rounded-md ui:px-3 ui:py-1 ui:text-start',
);
