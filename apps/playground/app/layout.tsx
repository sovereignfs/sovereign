import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ThemeFollower } from '../src/workbench/ThemeFollower';
import { THEME_SCRIPT } from '../src/workbench/theme';
import './globals.css';

export const metadata: Metadata = { title: 'Playground' };
export const viewport: Viewport = { viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {children}
        <ThemeFollower />
      </body>
    </html>
  );
}
