// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Row } from '../Row';

afterEach(cleanup);

/** Classes are unhashed under Vitest, so they are compared whole: `gapMd` is not `md`. */
const classes = (element: Element) => element.className.split(/\s+/).filter(Boolean);

describe('Row', () => {
  it('is centred, close together and wraps, unless told otherwise', () => {
    render(<Row data-testid="r" />);
    expect(classes(screen.getByTestId('r'))).toEqual(['row', 'wrap', 'gapSm', 'alignCenter']);
  });

  it('takes a gap, an alignment and where the room goes, and can be kept on one line', () => {
    render(<Row data-testid="r" gap="lg" align="end" justify="between" wrap={false} />);
    expect(classes(screen.getByTestId('r'))).toEqual([
      'row',
      'gapLg',
      'alignEnd',
      'justifyBetween',
    ]);
  });
});
