'use client';

import { useState } from 'react';
import { cn } from '../../lib/cn';

export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return (parts[0] ?? '').slice(0, 2).toUpperCase();
  return ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase();
}

const SIZE: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'ui:size-6 ui:text-label',
  md: 'ui:size-8 ui:text-xs',
  lg: 'ui:size-10 ui:text-sm',
};

/** Avatar — a person's picture, or their initials. From shadcn/ui's `avatar`. */
export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const look = {
    'data-slot': 'avatar',
    'data-size': size,
    'aria-label': name,
    className: cn(
      'ui:inline-flex ui:shrink-0 ui:items-center ui:justify-center ui:overflow-hidden ui:rounded-full ui:border ui:border-border',
      'ui:bg-card ui:font-sans ui:font-medium ui:text-foreground',
      SIZE[size],
      className,
    ),
  };

  if (src && !imgFailed) {
    return (
      <span {...look}>
        <img
          src={src}
          alt={name}
          className="ui:block ui:size-full ui:object-cover"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  return <span {...look}>{initials(name)}</span>;
}
