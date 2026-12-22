'use client';

import { useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';
import type { IconName } from '../Icon/Icon';
import { FloatingMenu } from '../Menu/FloatingMenu';

export interface UserMenuItem {
  label: string;
  icon: IconName;
  /** Optional when `href` is provided (a pure navigation entry needs no
   *  extra callback). Required otherwise (e.g. "Sign out"). */
  onSelect?: () => void;
  /** Renders the entry as a link (`<a href>`) instead of a button — same
   *  href-vs-onClick convention as `MobileAppsDrawer`'s items. */
  href?: string;
  destructive?: boolean;
}

export interface UserMenuProps {
  name?: string;
  email?: string;
  avatarUrl?: string;
  items: UserMenuItem[];
  /** Trigger button's accessible label. Defaults to "Account". */
  'aria-label'?: string;
  align?: 'left' | 'right';
  /** The picture's size: 36px, or 32px (`sm`) for a header. */
  size?: 'sm' | 'md';
}

function initials(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '?';
  const [first = '', second = ''] = trimmed.split(/\s+/);
  return (second ? first.charAt(0) + second.charAt(0) : first.slice(0, 2)).toUpperCase();
}

/** The person's picture, or their initials on the accent colour. */
function Face({
  src,
  words,
  className,
}: {
  src: string | undefined;
  words: string;
  className: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'ui:flex ui:shrink-0 ui:items-center ui:justify-center ui:overflow-hidden ui:rounded-full',
        'ui:bg-primary ui:font-sans ui:font-semibold ui:text-primary-foreground',
        className,
      )}
    >
      {src ? <img src={src} alt="" className="ui:size-full ui:object-cover" /> : initials(words)}
    </span>
  );
}

/**
 * UserMenu — the signed-in person's picture, which opens the menu of their account: who they are, then `items`, each with an `onSelect`, an
 * `href` or both. It knows nothing of accounts or sessions: a "Sign out" is an item whose `onSelect` signs out.
 *
 * It is a small menu beside the picture on a phone too, where `Menu` is a drawer. The arrow keys, Home, End and an item's first letters move
 * through it, as in `Menu`.
 */
export function UserMenu({
  name,
  email,
  avatarUrl,
  items,
  'aria-label': ariaLabel = 'Account',
  align = 'right',
  size = 'md',
}: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const displayName = name || email || '';

  return (
    <span className="ui:relative ui:inline-flex">
      <button
        ref={triggerRef}
        type="button"
        data-slot="user-menu"
        data-size={size}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          focusRing,
          'ui:relative ui:inline-flex ui:shrink-0 ui:cursor-pointer ui:rounded-full ui:border-0 ui:bg-transparent ui:p-0',
          // The circle stays small; what a finger may press does not.
          'ui:pointer-coarse:after:absolute ui:pointer-coarse:after:top-1/2 ui:pointer-coarse:after:left-1/2 ui:pointer-coarse:after:size-touch',
          'ui:pointer-coarse:after:[transform:translate(-50%,-50%)] ui:pointer-coarse:after:content-[""]',
        )}
      >
        <Face
          src={avatarUrl}
          words={displayName}
          className={cn('ui:text-xs', size === 'sm' ? 'ui:size-8' : 'ui:size-9')}
        />
      </button>
      <FloatingMenu
        open={open}
        onClose={() => setOpen(false)}
        items={items}
        aria-label={ariaLabel}
        align={align}
        width={240}
        anchor={triggerRef}
        triggerRef={triggerRef}
        opener={() => triggerRef.current}
        header={
          displayName && (
            <span className="ui:flex ui:items-center ui:gap-3 ui:px-2 ui:py-1.5">
              <Face src={avatarUrl} words={displayName} className="ui:size-9 ui:text-xs" />
              <span className="ui:flex ui:min-w-0 ui:flex-col">
                {name && (
                  <span className="ui:truncate ui:text-sm ui:font-semibold ui:text-foreground">
                    {name}
                  </span>
                )}
                {email && (
                  <span className="ui:truncate ui:text-xs ui:text-muted-foreground">{email}</span>
                )}
              </span>
            </span>
          )
        }
      />
    </span>
  );
}
