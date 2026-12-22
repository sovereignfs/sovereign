import type { HTMLAttributes, ReactNode } from 'react';
import type { LayoutGap } from '../Stack/Stack';
import styles from './Row.module.css';

export interface RowProps extends HTMLAttributes<HTMLDivElement> {
  /** Default `sm`, which suits buttons side by side. */
  gap?: LayoutGap;
  /** Default `center`. `end` lines a button up with the boxes of labelled fields beside it. */
  align?: 'start' | 'center' | 'end' | 'baseline';
  /** Default `start`. `between` puts a heading at one side and its action at the other. */
  justify?: 'start' | 'center' | 'end' | 'between';
  /** Default `true`: what does not fit goes to the next line, so a phone needs no rule of its own. */
  wrap?: boolean;
  children?: ReactNode;
}

const gapClass: Record<LayoutGap, string> = {
  xs: styles.gapXs as string,
  sm: styles.gapSm as string,
  md: styles.gapMd as string,
  lg: styles.gapLg as string,
  xl: styles.gapXl as string,
  '2xl': styles.gap2xl as string,
};

const alignClass: Record<NonNullable<RowProps['align']>, string | undefined> = {
  start: styles.alignStart,
  center: styles.alignCenter,
  end: styles.alignEnd,
  baseline: styles.alignBaseline,
};

const justifyClass: Record<NonNullable<RowProps['justify']>, string | undefined> = {
  start: undefined,
  center: styles.justifyCenter,
  end: styles.justifyEnd,
  between: styles.justifyBetween,
};

/** Row: parts side by side, evenly apart, wrapping when they do not fit. */
export function Row({
  gap = 'sm',
  align = 'center',
  justify = 'start',
  wrap = true,
  className,
  children,
  ...rest
}: RowProps) {
  const cls = [
    styles.row,
    wrap && styles.wrap,
    gapClass[gap],
    alignClass[align],
    justifyClass[justify],
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} {...rest}>
      {children}
    </div>
  );
}
