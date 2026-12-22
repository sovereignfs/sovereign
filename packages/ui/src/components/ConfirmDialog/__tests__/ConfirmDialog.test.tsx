// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from '../ConfirmDialog';

describe('ConfirmDialog', () => {
  afterEach(cleanup);

  it('renders the title and message when open', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        title="Remove passkey"
        message="This cannot be undone."
      />,
    );
    expect(screen.getByText('Remove passkey')).toBeTruthy();
    expect(screen.getByText('This cannot be undone.')).toBeTruthy();
  });

  it('renders rich message content', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        title="Remove plugin"
        message={
          <>
            Remove <strong>Example</strong>?
          </>
        }
      />,
    );
    expect(screen.getByText('Example').tagName).toBe('STRONG');
  });

  it('calls onClose on Cancel', () => {
    const onClose = vi.fn();
    render(
      <ConfirmDialog open onClose={onClose} onConfirm={() => {}} title="Remove" message="Sure?" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // As an app has it: closing sets its own `open`, and that must not count as a second closing.
  function StatefulConfirmDialog({ onCloseSpy }: { onCloseSpy: () => void }) {
    const [open, setOpen] = useState(true);
    return (
      <ConfirmDialog
        open={open}
        onClose={() => {
          onCloseSpy();
          setOpen(false);
        }}
        onConfirm={() => {}}
        title="Remove"
        message="Sure?"
      />
    );
  }

  it('calls onClose exactly once when a stateful consumer dismisses via Cancel', () => {
    const onCloseSpy = vi.fn();
    render(<StatefulConfirmDialog onCloseSpy={onCloseSpy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCloseSpy).toHaveBeenCalledOnce();
  });

  it('calls onClose exactly once when a stateful consumer dismisses via backdrop click', () => {
    const onCloseSpy = vi.fn();
    render(<StatefulConfirmDialog onCloseSpy={onCloseSpy} />);
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onCloseSpy).toHaveBeenCalledOnce();
  });

  it('calls onConfirm on the confirm action, without itself closing', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        title="Remove"
        message="Sure?"
        confirmLabel="Remove"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('uses custom confirm/cancel labels', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        title="Sign out"
        message="Sign out of this device?"
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
      />,
    );
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Stay signed in' })).toBeTruthy();
  });

  it('disables both actions and shows the error slot when pending', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        title="Remove plugin"
        message="Sure?"
        confirmLabel="Removing…"
        pending
        error="Server error — try again."
      />,
    );
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Removing…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('Server error — try again.')).toBeTruthy();
  });

  it('fills the button of a destructive action, and starts on the safe answer', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        title="Remove"
        message={<a href="/more">More about it</a>}
        confirmLabel="Remove"
        destructive
      />,
    );
    expect(screen.getByRole('button', { name: 'Remove' }).dataset.variant).toBe(
      'destructive-solid',
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove' });
    expect(
      document.getElementById(dialog.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe('More about it');
  });
});
