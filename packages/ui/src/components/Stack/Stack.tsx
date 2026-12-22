import type { HTMLAttributes, ReactNode } from 'react';
import styles from './Stack.module.css';

/**
 * The room between the parts of a layout, the same five steps in every layout component: 4, 8, 12, 16 and 20 pixels
 * (`--sv-space-1` to `--sv-space-5`). A name and not a length, so that two pages cannot choose 13 and 14.
 */
export type LayoutGap = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface StackProps extends HTMLAttributes<HTMLElement> {
  /** `ul` or `ol` when the parts are a list: give it `<li>` children. Default: `div`. */
  as?: 'div' | 'ul' | 'ol';
  /** Default `md`, for parts of one thing. `lg` or `xl` between the parts of a page. */
  gap?: LayoutGap;
  /** Default `stretch`: each part is as wide as the stack. */
  align?: 'stretch' | 'start' | 'center';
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

const alignClass: Record<NonNullable<StackProps['align']>, string | undefined> = {
  stretch: undefined,
  start: styles.alignStart,
  center: styles.alignCenter,
};

/** Stack: parts one under the other, evenly apart. The parts need no margins of their own. */
export function Stack({
  as: Tag = 'div',
  gap = 'md',
  align = 'stretch',
  className,
  children,
  ...rest
}: StackProps) {
  const cls = [
    styles.stack,
    Tag !== 'div' && styles.list,
    gapClass[gap],
    alignClass[align],
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Tag className={cls} {...rest}>
      {children}
    </Tag>
  );
}
