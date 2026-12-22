import { cn } from '../../lib/cn';
import { focusRingInside } from '../../lib/focus';

/**
 * A tab of `Tabs` and `NavTabs`: words over a line, which is in the text's colour under the chosen one. The weight is the same for all, so
 * that choosing one moves none. From shadcn/ui's `tabs`, its `line` variant.
 */
export const tabClass = (chosen: boolean): string =>
  cn(
    focusRingInside,
    'ui:relative ui:-mb-px ui:inline-flex ui:min-h-control-md ui:shrink-0 ui:items-center ui:px-3',
    'ui:border-0 ui:border-b-2 ui:border-solid ui:bg-transparent ui:font-sans ui:text-sm ui:leading-none ui:font-medium',
    'ui:whitespace-nowrap ui:no-underline ui:cursor-pointer ui:rounded-none ui:transition-[color,border-color]',
    chosen
      ? 'ui:border-primary ui:text-foreground'
      : 'ui:border-transparent ui:text-muted-foreground ui:hover:text-foreground',
  );
