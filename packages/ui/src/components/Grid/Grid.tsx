import type { HTMLAttributes, ReactNode } from 'react';
import type { LayoutGap } from '../Stack/Stack';
import styles from './Grid.module.css';

export interface GridProps extends HTMLAttributes<HTMLElement> {
  /** `ul` when the cells are a list: give it `<li>` children. Default: `div`. */
  as?: 'div' | 'ul';
  /**
   * Default `2`. A number is that many equal columns, and one on a phone (768px and below). `auto` is as many as fit at
   * 16rem or more each, for cards.
   */
  columns?: 2 | 3 | 4 | 'auto';
  /** Default `md`. */
  gap?: LayoutGap;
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

const columnsClass: Record<NonNullable<GridProps['columns']>, string> = {
  2: styles.two as string,
  3: styles.three as string,
  4: styles.four as string,
  auto: styles.auto as string,
};

/** Grid: parts in equal columns, one column on a phone. */
export function Grid({
  as: Tag = 'div',
  columns = 2,
  gap = 'md',
  className,
  children,
  ...rest
}: GridProps) {
  const cls = [
    styles.grid,
    Tag === 'ul' && styles.list,
    columnsClass[columns],
    gapClass[gap],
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
