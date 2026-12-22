// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../../Input/Input';
import { FormDialog, type FormDialogProps } from '../FormDialog';

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const draw = async (props: Partial<FormDialogProps> = {}) => {
  const onClose = vi.fn();
  const onSubmit = vi.fn();
  const sentOutside = vi.fn();
  await act(async () => {
    render(
      <form onSubmit={sentOutside}>
        <FormDialog
          open
          onClose={onClose}
          onSubmit={onSubmit}
          title="New list"
          submitLabel="Make the list"
          {...props}
        >
          <Input aria-label="Name" />
        </FormDialog>
      </form>,
    );
  });
  return { onClose, onSubmit, sentOutside };
};

describe('FormDialog', () => {
  it('is named by the title it shows, and starts in the first field', async () => {
    await draw({ description: 'Everyone sees it.' });
    expect(screen.getByRole('dialog', { name: 'New list' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'New list', level: 2 })).toBeTruthy();
    expect(screen.getByText('Everyone sees it.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }));
  });

  it('is sent once, leaves the page where it is, and sends no form around it', async () => {
    const { onSubmit, onClose, sentOutside } = await draw();
    const form = screen.getByRole('button', { name: 'Make the list' }).closest('form');
    // False: the browser was told not to send it.
    expect(fireEvent.submit(form as HTMLFormElement)).toBe(false);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(sentOutside).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel and on Escape', async () => {
    const { onClose } = await draw();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('turns its buttons off while it is sent, and says why it failed', async () => {
    await draw({ pending: true, submitLabel: 'Making…', error: 'That name is taken.' });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Making…' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('That name is taken.');
  });
});
