import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn';

/**
 * How a button is drawn, for `Button` and `ButtonLink` alike. From shadcn/ui's `button`, on our heights and weights: the height is the
 * shared control height, which is the touch target under a finger, and not what the padding adds up to. A theme preset gives the shadow
 * and how far a press moves it; both are nothing by default.
 */
const variants = cva(
  [
    'ui:inline-flex ui:items-center ui:justify-center ui:gap-2 ui:border ui:rounded-md',
    'ui:font-sans ui:text-sm ui:leading-[1.25] ui:select-none ui:cursor-pointer ui:touch-manipulation',
    'ui:transition-[background-color,border-color,color,transform,box-shadow] ui:[box-shadow:var(--sv-button-shadow)]',
    'ui:focus-visible:outline-2 ui:focus-visible:outline-offset-2 ui:focus-visible:outline-ring',
    'ui:active:not-disabled:[transform:translate(var(--sv-button-press-x),var(--sv-button-press-y))]',
    'ui:active:not-disabled:[box-shadow:none]',
    'ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
  ],
  {
    variants: {
      variant: {
        primary:
          'ui:border-transparent ui:bg-primary ui:text-primary-foreground ui:hover:not-disabled:bg-primary-hover ui:active:not-disabled:bg-primary-pressed',
        secondary:
          'ui:bg-background ui:text-foreground ui:border-input ui:hover:not-disabled:bg-muted ui:active:not-disabled:bg-muted-pressed',
        ghost:
          'ui:border-transparent ui:bg-transparent ui:text-foreground ui:hover:not-disabled:bg-muted ui:active:not-disabled:bg-muted-pressed',
        destructive:
          'ui:bg-transparent ui:text-destructive ui:border-destructive-border ui:hover:not-disabled:bg-destructive-surface ui:active:not-disabled:bg-destructive-pressed',
        /** Filled, for the button that does it in `ConfirmDialog`. `Button` does not offer it: beside other buttons it would shout. */
        'destructive-solid':
          'ui:border-transparent ui:bg-destructive-solid ui:text-destructive-solid-foreground ui:hover:not-disabled:bg-destructive-solid-hover ui:active:not-disabled:bg-destructive-solid-pressed',
      },
      size: {
        sm: 'ui:min-h-control-sm ui:font-medium',
        md: 'ui:min-h-control-md ui:font-semibold',
        lg: 'ui:min-h-control-lg ui:font-semibold',
      },
      /** Only an icon: a square of the size's height. */
      iconOnly: { true: 'ui:shrink-0 ui:aspect-square ui:p-0', false: 'ui:py-1' },
    },
    compoundVariants: [
      { size: 'sm', iconOnly: false, className: 'ui:px-3' },
      { size: 'md', iconOnly: false, className: 'ui:px-4' },
      { size: 'lg', iconOnly: false, className: 'ui:px-5' },
    ],
    defaultVariants: { iconOnly: false },
  },
);

export const buttonClass = (look: Parameters<typeof variants>[0], className?: string): string =>
  cn(variants(look), className);
