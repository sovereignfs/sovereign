// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Separator } from '../Separator';

afterEach(cleanup);

describe('Separator', () => {
  it('is only a line, unless it is said to part two groups', () => {
    const line = render(<Separator />);
    expect(line.queryByRole('separator')).toBeNull();
    line.unmount();
    const { getByRole } = render(<Separator semantic orientation="vertical" />);
    expect(getByRole('separator').getAttribute('aria-orientation')).toBe('vertical');
  });
});
