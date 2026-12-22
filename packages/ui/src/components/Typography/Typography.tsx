import type { ElementType, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type TypographyVariant = 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'caption' | 'label';

const DEFAULT_TAG: Record<TypographyVariant, ElementType> = {
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  body: 'p',
  caption: 'p',
  label: 'span',
};

const LOOK: Record<TypographyVariant, string> = {
  h1: 'ui:m-0 ui:text-2xl ui:font-semibold ui:text-foreground',
  h2: 'ui:m-0 ui:text-xl ui:font-semibold ui:text-foreground',
  h3: 'ui:m-0 ui:text-lg ui:font-semibold ui:text-foreground',
  h4: 'ui:m-0 ui:text-base ui:font-semibold ui:text-foreground',
  body: 'ui:m-0 ui:text-sm ui:text-foreground',
  caption: 'ui:m-0 ui:text-caption ui:text-muted-foreground',
  label:
    'ui:text-label ui:font-semibold ui:text-muted-foreground ui:uppercase ui:tracking-[0.04em]',
};

export interface TypographyProps {
  variant: TypographyVariant;
  children: ReactNode;
  /** Override the rendered tag while keeping the variant's visual style —
   * e.g. `variant="h1" as="div"` to avoid a second `<h1>` on a page that
   * already has one. */
  as?: ElementType;
  className?: string;
}

/** Typography — text bound to the design system's font-size/weight scale. */
export function Typography({ variant, children, as, className }: TypographyProps) {
  const Tag = as ?? DEFAULT_TAG[variant];
  return (
    <Tag data-slot="typography" data-variant={variant} className={cn(LOOK[variant], className)}>
      {children}
    </Tag>
  );
}
