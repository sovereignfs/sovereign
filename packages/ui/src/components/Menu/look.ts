import { cn } from '../../lib/cn';

/** How a menu's parts are drawn, for the floating menu, the phone's drawer and the plain list alike. From shadcn/ui's `dropdown-menu`. */
export const menuItemClass = (destructive = false): string =>
  cn(
    'ui:flex ui:w-full ui:min-h-control-md ui:items-center ui:gap-2 ui:rounded-sm ui:px-2 ui:py-1',
    'ui:bg-transparent ui:font-sans ui:text-sm ui:leading-[1.25] ui:text-start ui:cursor-pointer ui:select-none',
    'ui:focus-visible:outline-2 ui:focus-visible:-outline-offset-2 ui:focus-visible:outline-ring',
    'ui:disabled:opacity-50 ui:disabled:cursor-not-allowed ui:data-disabled:opacity-50 ui:data-disabled:cursor-not-allowed',
    destructive
      ? 'ui:text-destructive ui:hover:not-disabled:bg-destructive-surface ui:data-highlighted:bg-destructive-surface'
      : 'ui:text-foreground ui:hover:not-disabled:bg-accent ui:data-highlighted:bg-accent',
  );
export const menuLabelClass =
  'ui:px-2 ui:pt-2 ui:pb-1 ui:text-xs ui:font-medium ui:text-muted-foreground';
export const menuSeparatorClass = 'ui:-mx-1 ui:my-1 ui:h-px ui:bg-border';
/** Kept free for the tick on every item of a set, so that their words line up. */
export const menuTickClass =
  'ui:inline-flex ui:size-4 ui:shrink-0 ui:items-center ui:justify-center';
