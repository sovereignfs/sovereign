import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type BadgeVariant = 'role' | 'status' | 'mono';
export type BadgeSize = 'xs' | 'sm' | 'md' | 'lg';
export type BadgeStatus =
  'active' | 'enabled' | 'deactivated' | 'failed' | 'invited' | 'pending' | 'neutral';

export interface BadgeProps {
  variant?: BadgeVariant;
  /** 'xs' | 'sm' | 'md' (default) | 'lg'. 'md' is the badge's original — and
   * until now, only — size, so the default renders unchanged. 'xs' is the
   * smallest tier (`--sv-font-size-2xs`, 10px) — for a badge sitting inline
   * next to larger text (e.g. a status chip beside a card's headline value)
   * where even 'sm' still reads oversized next to it. */
  size?: BadgeSize;
  /** Only relevant when variant="status" — determines the dot colour. */
  status?: BadgeStatus;
  /** Forces ALL CAPS display regardless of the case `children` is passed
   * in. Defaults to `true` — every existing badge in the app relies on
   * this. Set `false` for a title-case badge that renders exactly the text
   * passed in (e.g. "Owner" instead of "OWNER"). */
  uppercase?: boolean;
  children: ReactNode;
}

const DOT: Record<BadgeStatus, string> = {
  active: 'ui:bg-success',
  enabled: 'ui:bg-success',
  deactivated: 'ui:bg-destructive',
  failed: 'ui:bg-destructive',
  invited: 'ui:bg-warning',
  pending: 'ui:bg-warning',
  neutral: 'ui:bg-muted-foreground',
};

const green = 'ui:bg-success-surface ui:border-success-border ui:text-success';
const red = 'ui:bg-destructive-surface ui:border-destructive-border ui:text-destructive';
const amber = 'ui:bg-warning-surface ui:border-warning-border ui:text-warning';

const CHIP: Record<BadgeStatus, string> = {
  active: green,
  enabled: green,
  deactivated: red,
  failed: red,
  invited: amber,
  pending: amber,
  neutral: 'ui:bg-muted ui:border-border ui:text-muted-foreground',
};

const DOT_SIZE: Record<BadgeSize, string> = {
  xs: 'ui:size-1',
  sm: 'ui:size-[5px]',
  md: 'ui:size-1.5',
  lg: 'ui:size-2',
};

/** `status` stands closer on the left at every size: the dot and its gap already read as space before the text. */
const badge = cva(
  'ui:inline-flex ui:items-center ui:gap-1 ui:border ui:rounded-sm ui:whitespace-nowrap ui:select-none',
  {
    variants: {
      variant: {
        role: 'ui:font-sans ui:font-semibold ui:bg-muted ui:border-border ui:text-foreground',
        status: 'ui:font-sans ui:font-medium',
        mono: 'ui:font-mono ui:bg-muted ui:border-border ui:text-muted-foreground',
      },
      size: {
        xs: 'ui:py-px ui:pr-[3px] ui:text-2xs ui:leading-none',
        sm: 'ui:py-px ui:pr-1 ui:text-label ui:leading-none',
        md: 'ui:py-0.5 ui:pr-2',
        lg: 'ui:py-[3px] ui:pr-3 ui:text-sm ui:leading-none',
      },
      uppercase: { true: 'ui:uppercase ui:tracking-[0.05em]', false: '' },
    },
    compoundVariants: [
      { variant: 'role', size: 'md', className: 'ui:text-label ui:leading-none' },
      { variant: ['status', 'mono'], size: 'md', className: 'ui:text-xs ui:leading-none' },
      { variant: ['role', 'mono'], size: 'xs', className: 'ui:pl-[3px]' },
      { variant: ['role', 'mono'], size: 'sm', className: 'ui:pl-1' },
      { variant: ['role', 'mono'], size: 'md', className: 'ui:pl-2' },
      { variant: ['role', 'mono'], size: 'lg', className: 'ui:pl-3' },
      { variant: 'status', size: 'xs', className: 'ui:pl-0.5' },
      { variant: 'status', size: 'sm', className: 'ui:pl-[3px]' },
      { variant: 'status', size: 'md', className: 'ui:pl-1' },
      { variant: 'status', size: 'lg', className: 'ui:pl-2' },
    ],
  },
);

/**
 * Badge — compact label for roles, lifecycle states, and type/version tags.
 *
 * - `role`   neutral surface + border, semibold — for Owner / Admin / User
 * - `status` tinted chip with leading colour dot — for Active / Deactivated / etc.
 * - `mono`   monospace font, neutral surface — for platform / community / v0.1.0
 *
 * Four sizes (`xs`/`sm`/`md`/`lg`, default `md`). ALL CAPS by default
 * (`uppercase`) — set `uppercase={false}` for a title-case badge instead. From shadcn/ui's `badge`.
 */
export function Badge({
  variant = 'role',
  size = 'md',
  status = 'neutral',
  uppercase = true,
  children,
}: BadgeProps) {
  const isStatus = variant === 'status';

  return (
    <span
      data-slot="badge"
      data-variant={variant}
      data-size={size}
      data-status={isStatus ? status : undefined}
      data-uppercase={uppercase || undefined}
      className={cn(badge({ variant, size, uppercase }), isStatus && CHIP[status])}
    >
      {isStatus && (
        <span
          className={cn('ui:inline-block ui:shrink-0 ui:rounded-full', DOT_SIZE[size], DOT[status])}
          aria-hidden
        />
      )}
      {children}
    </span>
  );
}
