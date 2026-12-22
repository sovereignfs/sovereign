// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Skeleton } from '../Skeleton';

afterEach(cleanup);

describe('Skeleton', () => {
  it('is hidden from a screen reader, in every shape', () => {
    for (const shape of ['block', 'text', 'circle'] as const) {
      const { container, unmount } = render(<Skeleton shape={shape} />);
      expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
      unmount();
    }
  });

  it('has as many lines of text as asked for, and the size it is given', () => {
    const { container } = render(<Skeleton shape="text" lines={3} />);
    expect(container.firstElementChild?.children).toHaveLength(3);
    const box = render(<Skeleton width={120} height="2rem" />).container.firstElementChild;
    expect((box as HTMLElement).style.width).toBe('120px');
    expect((box as HTMLElement).style.height).toBe('2rem');
  });
});
