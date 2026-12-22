'use client';

import { useEffect } from 'react';
import { THEME_KEY } from './theme';

/** Follows a theme chosen in another document of this browser, so that a framed screen changes without being loaded again. */
export function ThemeFollower() {
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key === THEME_KEY && (event.newValue === 'light' || event.newValue === 'dark'))
        document.documentElement.dataset.theme = event.newValue;
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, []);
  return null;
}
