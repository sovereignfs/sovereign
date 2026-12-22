// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Stack } from '../Stack';

afterEach(cleanup);

/** Classes are unhashed under Vitest, so they are compared whole: `gapMd` is not `md`. */
const classes = (element: Element) => element.className.split(/\s+/).filter(Boolean);

describe('Stack', () => {
  it('is a div with the middle gap, and passes on what it is given', () => {
    render(<Stack data-testid="s" className="mine" />);
    const stack = screen.getByTestId('s');
    expect(stack.tagName).toBe('DIV');
    expect(classes(stack)).toEqual(['stack', 'gapMd', 'mine']);
  });

  it('takes each gap and an alignment', () => {
    const { rerender } = render(<Stack data-testid="s" />);
    for (const [gap, cls] of [
      ['xs', 'gapXs'],
      ['sm', 'gapSm'],
      ['lg', 'gapLg'],
      ['xl', 'gapXl'],
    ] as const) {
      rerender(<Stack data-testid="s" gap={gap} align="start" />);
      expect(classes(screen.getByTestId('s'))).toEqual(['stack', cls, 'alignStart']);
    }
  });

  it('is a real list when asked, without a list’s look', () => {
    render(
      <Stack as="ul">
        <li>Milk</li>
      </Stack>,
    );
    expect(classes(screen.getByRole('list'))).toContain('list');
  });
});
