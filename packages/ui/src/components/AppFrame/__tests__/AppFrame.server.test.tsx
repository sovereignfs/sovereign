// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppFrame } from '../AppFrame';
import type { AppSidebarBlock } from '../../AppSidebar/AppSidebar';

/**
 * The frame as the server draws it, before any script has run. The server cannot know the width of the screen, so what it sends must
 * already be right on a phone and on a wide screen, by the stylesheet alone: a phone must never be shown the desktop header and the
 * sidebar until the page's script has loaded. CSS Module class names are their literal names in tests (vitest.config.ts).
 */

const css = readFileSync(path.join(import.meta.dirname, '..', 'AppFrame.module.css'), 'utf8');

/** The selectors the stylesheet sets to `display: none` inside the `@media` rules whose query is exactly `query`. */
function hiddenBy(query: string): string[] {
  const selectors: string[] = [];
  const opener = `@media ${query} {`;
  let at = css.indexOf(opener);
  while (at !== -1) {
    // The block's body: from the opener to the brace that closes it.
    let depth = 1;
    let i = at + opener.length;
    const start = i;
    while (depth > 0 && i < css.length) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}') depth -= 1;
      i += 1;
    }
    const body = css.slice(start, i - 1);
    for (const rule of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (/display:\s*none/.test(rule[2] ?? '')) {
        selectors.push(
          ...(rule[1] ?? '').split(',').map((s) => s.replace(/\/\*[\s\S]*?\*\//g, '').trim()),
        );
      }
    }
    at = css.indexOf(opener, i);
  }
  return selectors;
}

const PHONE = '(max-width: 768px)';
const WIDE = 'not all and (max-width: 768px)';

/** Whether the element, or one around it, is hidden by the stylesheet at that width. */
function hiddenAt(query: string, element: Element): boolean {
  const selectors = hiddenBy(query);
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (selectors.some((selector) => node?.matches(selector))) return true;
  }
  return false;
}

const blocks: AppSidebarBlock[] = [
  { id: 'places', items: [{ id: 'home', label: 'Home', icon: 'house', href: '/', active: true }] },
];

const frame = (
  <AppFrame
    appId="shopper"
    name="Shopper"
    brand={<a href="/">shopper.</a>}
    pageKind="home"
    blocks={blocks}
    avatarMenu={<button type="button">Account</button>}
    footer={{
      leftIcons: [{ icon: <span />, label: 'Home', href: '/' }],
      rightIcons: [{ icon: <span />, label: 'Cards', href: '/cards' }],
      launcherLabel: 'Lists',
    }}
  >
    <p>The page</p>
  </AppFrame>
);

function serverMarkup(): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = renderToString(frame);
  return host;
}

function installMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe("AppFrame's server-rendered markup", () => {
  it('hides the desktop header and the full sidebar at phone width, with no script', () => {
    const page = serverMarkup();
    const header = page.querySelector('header');
    const sidebar = page.querySelector('nav[data-sidebar=full]');
    expect(header).not.toBeNull();
    expect(sidebar).not.toBeNull();
    expect(hiddenAt(PHONE, header as Element)).toBe(true);
    expect(hiddenAt(PHONE, sidebar as Element)).toBe(true);
  });

  it("draws the phone's header and footer at phone width, and hides them on a wide screen", () => {
    const page = serverMarkup();
    const menu = page.querySelector('button[aria-label="Open the navigation"]');
    const footer = page.querySelector('nav[aria-label="App navigation"]');
    expect(menu).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(hiddenAt(PHONE, menu as Element)).toBe(false);
    expect(hiddenAt(PHONE, footer as Element)).toBe(false);
    expect(hiddenAt(WIDE, menu as Element)).toBe(true);
    expect(hiddenAt(WIDE, footer as Element)).toBe(true);
  });

  it('leaves the desktop header and sidebar drawn on a wide screen', () => {
    const page = serverMarkup();
    expect(hiddenAt(WIDE, page.querySelector('header') as Element)).toBe(false);
    expect(hiddenAt(WIDE, page.querySelector('nav[data-sidebar=full]') as Element)).toBe(false);
  });

  it.each([
    ['a phone', true],
    ['a wide screen', false],
  ])('hydrates on %s with no mismatch, then keeps only that screen’s chrome', async (_, phone) => {
    installMatchMedia(phone);
    // hydrateRoot is driven by hand here, not through Testing Library, which would say so itself.
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    container.innerHTML = renderToString(frame);
    document.body.appendChild(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(container, frame, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(container.querySelector('header') !== null).toBe(!phone);
    expect(container.querySelector('nav[data-sidebar=full]') !== null).toBe(!phone);
    expect(container.querySelector('button[aria-label="Open the navigation"]') !== null).toBe(
      phone,
    );
    expect(container.querySelector('nav[aria-label="App navigation"]') !== null).toBe(phone);
  });
});
