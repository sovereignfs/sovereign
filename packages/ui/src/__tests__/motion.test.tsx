// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { usePrefersReducedMotion } from '../motion';

let matches = false;
function installMatchMedia() {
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

function ReducedMotionHarness() {
  const reduced = usePrefersReducedMotion();
  return <span data-testid="out">{String(reduced)}</span>;
}

describe('usePrefersReducedMotion', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('defaults to false and reflects a true matchMedia result after mount', () => {
    matches = true;
    installMatchMedia();
    const { getByTestId } = render(<ReducedMotionHarness />);
    expect(getByTestId('out').textContent).toBe('true');
  });

  it('reflects a false matchMedia result', () => {
    matches = false;
    installMatchMedia();
    const { getByTestId } = render(<ReducedMotionHarness />);
    expect(getByTestId('out').textContent).toBe('false');
  });
});
