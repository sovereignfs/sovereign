// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Grid } from '../Grid';

afterEach(cleanup);

/** Classes are unhashed under Vitest, so they are compared whole: `gapMd` is not `md`. */
const classes = (element: Element) => element.className.split(/\s+/).filter(Boolean);

describe('Grid', () => {
  it('is two columns with the middle gap', () => {
    render(<Grid data-testid="g" />);
    expect(classes(screen.getByTestId('g'))).toEqual(['grid', 'two', 'gapMd']);
  });

  it('takes a number of columns, or as many as fit', () => {
    const { rerender } = render(<Grid data-testid="g" columns={4} />);
    expect(classes(screen.getByTestId('g'))).toContain('four');
    rerender(<Grid data-testid="g" columns="auto" />);
    expect(classes(screen.getByTestId('g'))).toContain('auto');
  });

  it('is a real list when asked', () => {
    render(
      <Grid as="ul">
        <li>One</li>
      </Grid>,
    );
    expect(classes(screen.getByRole('list'))).toContain('list');
  });
});
