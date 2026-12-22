import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'article' | 'li';
  interactive?: boolean;
  padding?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const PADDING: Record<NonNullable<CardProps['padding']>, string> = {
  sm: 'ui:p-3',
  md: 'ui:p-4',
  lg: 'ui:p-8 ui:phone:p-5',
};

/** Card — a raised box. `md` is the inset of a list's row and an alert, so that what is in them starts on one line. From shadcn/ui's `card`. */
export function Card({
  as: Tag = 'div',
  interactive = false,
  padding = 'md',
  className,
  children,
  ...rest
}: CardProps) {
  const cls = cn(
    'ui:bg-card ui:border ui:border-border ui:rounded-lg ui:[box-shadow:var(--sv-shadow-card)]',
    PADDING[padding],
    interactive &&
      cn(
        'ui:block ui:cursor-pointer ui:transition-[border-color] ui:hover:border-input',
        focusRing,
      ),
    className,
  );

  return (
    <Tag
      data-slot="card"
      data-padding={padding}
      data-interactive={interactive || undefined}
      className={cls}
      {...rest}
    >
      {children}
    </Tag>
  );
}
