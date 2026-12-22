import type { InputHTMLAttributes, Ref } from 'react';
import { cn } from '../../lib/cn';
import { fieldBase, fieldBox, fieldText, fieldTouchText } from '../../lib/field';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** React 19 ref-as-prop — no `forwardRef` needed. Not part of
   *  `InputHTMLAttributes` (refs aren't a DOM attribute), so it's added
   *  explicitly here; left out of the destructure below so it flows through
   *  `...rest` straight onto the underlying `<input>`. */
  ref?: Ref<HTMLInputElement>;
};

/**
 * Input — the primitive text field. Presentational and RSC-safe: it forwards
 * all native input props to the underlying `<input>`. From shadcn/ui's `input`.
 */
export function Input({ type = 'text', className, ...rest }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldBase,
        fieldBox,
        fieldTouchText,
        fieldText,
        'ui:h-control-md ui:px-3 ui:py-1 ui:rounded-md ui:leading-[1.5]',
        className,
      )}
      {...rest}
    />
  );
}
