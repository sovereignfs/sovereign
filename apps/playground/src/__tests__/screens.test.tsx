// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SCREEN_LIST,
  STATE_LIST,
  addressOf,
  isScreenId,
  readState,
  readWidth,
  viewAt,
} from '../catalogue';
import { SCREENS } from '../screens';

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  HTMLDialogElement.prototype.close ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('every screen in every state', () => {
  it.each(SCREEN_LIST.flatMap(({ id }) => STATE_LIST.map((state) => [id, state.id] as const)))(
    '%s, %s: is drawn in the shared frame with no complaint',
    (id, state) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const Screen = SCREENS[id];
      render(<Screen state={state} />);
      expect(document.querySelectorAll('#sv-app-shell')).toHaveLength(1);
      expect(error).not.toHaveBeenCalled();
    },
  );
});

describe('the list', () => {
  it('opens a thing in the right column, and closes it', () => {
    const Screen = SCREENS.list;
    render(<Screen state="typical" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Book the train' }));
    expect(screen.getByRole('heading', { name: 'Book the train', level: 2 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('heading', { name: 'Book the train', level: 2 })).toBeNull();
  });
});

describe('the address', () => {
  it('falls back to what is usual for anything it does not know', () => {
    expect(readState('nonsense')).toBe('typical');
    expect(readState(['empty', 'long'])).toBe('typical');
    expect(readWidth(undefined)).toBe('desktop');
    expect(isScreenId('constructor')).toBe(false);
  });

  it('is read back as what it was made from, and is nothing for any other page', () => {
    const { pathname, search } = new URL(addressOf('list', 'long'), 'http://localhost');
    expect(viewAt({ pathname, search })).toEqual({ screen: 'list', state: 'long' });
    expect(viewAt({ pathname: '/list', search: '' })).toBeNull();
    expect(viewAt({ pathname: '/screens/elsewhere', search: '' })).toBeNull();
  });
});
