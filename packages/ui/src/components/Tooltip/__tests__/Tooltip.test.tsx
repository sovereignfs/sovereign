// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Tooltip } from '../Tooltip';

afterEach(cleanup);
const shown = () => document.querySelector<HTMLElement>('[data-slot="tooltip"]');

describe('Tooltip', () => {
  it('describes the control itself, shown or not', () => {
    render(
      <Tooltip content="Copies the link">
        <button>Copy</button>
      </Tooltip>,
    );
    const words = screen.getByRole('tooltip', { hidden: true });
    expect(words.textContent).toBe('Copies the link');
    expect(screen.getByRole('button', { name: 'Copy' }).getAttribute('aria-describedby')).toBe(
      words.id,
    );
    expect(shown()).toBeNull();
  });

  it('is shown on the keyboard’s focus, on the side asked for, and goes with Escape', async () => {
    render(
      <Tooltip content="Hint" side="right">
        <button>One</button>
      </Tooltip>,
    );
    const button = screen.getByRole('button', { name: 'One' });
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'Tab' });
      button.focus();
    });
    await waitFor(() => expect(shown()?.textContent).toBe('Hint'));
    expect(shown()?.dataset.side).toBe('right');
    await act(async () => {
      fireEvent.keyDown(button, { key: 'Escape' });
    });
    await waitFor(() => expect(shown()).toBeNull());
  });

  it('gives two tooltips two ids', () => {
    render(
      <>
        <Tooltip content="A">
          <button>A</button>
        </Tooltip>
        <Tooltip content="B">
          <button>B</button>
        </Tooltip>
      </>,
    );
    const [a, b] = screen.getAllByRole('tooltip', { hidden: true });
    expect(a?.id).not.toBe(b?.id);
  });
});
