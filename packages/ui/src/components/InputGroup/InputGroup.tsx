import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface InputGroupProps {
  /** One `Input`, or a control made of one such as `CurrencyInput`. It keeps its own label, `id` and `aria-invalid`. */
  children: ReactNode;
  /** Before the text: an icon, a currency, `https://`. */
  start?: ReactNode;
  /** After the text: a unit, a `Kbd`, or a small `Button`. */
  end?: ReactNode;
  className?: string;
}

const side =
  'ui:flex ui:shrink-0 ui:items-center ui:gap-1 ui:text-sm ui:whitespace-nowrap ui:text-muted-foreground';

/**
 * InputGroup — a field with something in it beside the text: an icon, a unit or a button. The box, its focus ring and its error colour are
 * the group's, and the field in it has none of its own. From shadcn/ui's `input-group`.
 *
 * What is beside the text is not part of the field's name: when it matters, say it in the label too ("Weight in kg").
 */
export function InputGroup({ children, start, end, className }: InputGroupProps) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        'ui:flex ui:h-control-md ui:w-full ui:min-w-0 ui:items-center ui:rounded-md ui:border ui:border-input ui:bg-background',
        'ui:transition-[border-color,box-shadow]',
        'ui:has-[input:focus-visible]:border-primary ui:has-[input:focus-visible]:[box-shadow:0_0_0_2px_var(--sv-color-focus-ring)]',
        'ui:has-[input[aria-invalid=true]]:border-destructive',
        'ui:has-[input:disabled]:cursor-not-allowed ui:has-[input:disabled]:opacity-50',
        // The field gives its box to the group.
        'ui:[&_input]:h-full ui:[&_input]:flex-1 ui:[&_input]:border-0 ui:[&_input]:bg-transparent ui:[&_input]:[box-shadow:none] ui:[&_input]:disabled:opacity-100',
        className,
      )}
    >
      {start !== undefined && <span className={cn(side, 'ui:pl-3')}>{start}</span>}
      {children}
      {end !== undefined && (
        // A button in it keeps as much room at the end as above and below it.
        <span
          className={cn(
            side,
            'ui:h-full ui:pr-3 ui:has-[button]:pr-1 ui:[&_button]:h-[calc(100%-0.5rem)] ui:[&_button]:min-h-0 ui:[&_button]:rounded-sm',
          )}
        >
          {end}
        </span>
      )}
    </div>
  );
}
