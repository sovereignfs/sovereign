import { cn } from './cn';

/** The box of a checkbox and the circle of a radio: 18px, filled with the accent when chosen. */
export const choiceBox = (checked: boolean, invalid = false): string =>
  cn(
    'ui:relative ui:flex ui:shrink-0 ui:items-center ui:justify-center ui:size-[18px] ui:border-[1.5px]',
    'ui:transition-[background-color,border-color]',
    'ui:has-focus-visible:outline-2 ui:has-focus-visible:outline-offset-2 ui:has-focus-visible:outline-ring',
    checked
      ? 'ui:bg-primary ui:border-primary ui:text-primary-foreground'
      : cn('ui:bg-background', invalid ? 'ui:border-destructive' : 'ui:border-input'),
  );

/**
 * The native control over the box, unseen. Under a finger it is as large as a touch target and stays centred on the box, whose size and
 * place do not change.
 */
export const choiceInput = [
  'ui:absolute ui:top-1/2 ui:left-1/2 ui:[transform:translate(-50%,-50%)] ui:size-full ui:pointer-coarse:size-touch',
  'ui:opacity-0 ui:cursor-pointer ui:disabled:cursor-not-allowed ui:focus-visible:outline-none',
].join(' ');
