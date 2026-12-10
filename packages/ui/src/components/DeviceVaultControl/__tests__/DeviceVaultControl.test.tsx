// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceVaultControl, type DeviceVaultControlProps } from '../DeviceVaultControl';

// jsdom has no native dialog: the minimum ConfirmDialog needs (as its own test does).
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    queueMicrotask(() => this.dispatchEvent(new Event('close')));
  };
});
afterEach(cleanup);

const LONG = 'a passphrase long enough';
const props = (more: Partial<DeviceVaultControlProps> = {}): DeviceVaultControlProps => ({
  appName: 'Notes',
  passkeys: [
    { id: 'a', name: 'iPhone', addedAt: Date.UTC(2026, 10, 20), lastUsedAt: Date.UTC(2026, 11, 1) },
  ],
  onAddPasskey: vi.fn(),
  onRemovePasskey: vi.fn(),
  onChangePassphrase: vi.fn(),
  onLockNow: vi.fn(),
  onErase: vi.fn(),
  ...more,
});
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('DeviceVaultControl', () => {
  it('lists the passkeys, and says plainly when there is none', () => {
    const { rerender } = render(<DeviceVaultControl {...props()} />);
    const list = screen.getByRole('list', { name: 'Passkeys' });
    expect(list.textContent).toMatch(/iPhone/);
    expect(list.textContent).toMatch(/Added .* · Last used /);
    rerender(<DeviceVaultControl {...props({ passkeys: [] })} />);
    expect(screen.queryByRole('list')).toBeNull();
    expect(document.body.textContent).toMatch(/Notes opens with your passphrase/);
  });

  it('locks now with one tap', () => {
    const p = props();
    render(<DeviceVaultControl {...p} />);
    click('Lock now');
    expect(p.onLockNow).toHaveBeenCalledOnce();
  });

  it('adds a passkey after the passphrase is shown again, under the name given, or a plain one', () => {
    const p = props();
    render(<DeviceVaultControl {...p} />);
    click('Add a passkey');
    type('Name', 'iPad');
    type('Your current passphrase', LONG);
    click('Add a passkey');
    expect(p.onAddPasskey).toHaveBeenCalledWith('iPad', { passphrase: LONG });
    cleanup();
    const q = props();
    render(<DeviceVaultControl {...q} />);
    click('Add a passkey');
    type('Your current passphrase', LONG);
    click('Add a passkey');
    expect(q.onAddPasskey).toHaveBeenCalledWith('This device', { passphrase: LONG });
  });

  it('proves with a passkey instead, when there is one: nothing typed, nothing sent but the ask', () => {
    const p = props();
    render(<DeviceVaultControl {...p} />);
    click('Change passphrase');
    type('New passphrase', LONG);
    type('Repeat the new passphrase', LONG);
    click('Use a passkey instead');
    expect(p.onChangePassphrase).toHaveBeenCalledWith(LONG, {});
  });

  it('offers no passkey to prove with when there is none', () => {
    render(<DeviceVaultControl {...props({ passkeys: [] })} />);
    click('Add a passkey');
    expect(screen.queryByRole('button', { name: 'Use a passkey instead' })).toBeNull();
  });

  it('will not change to a short passphrase, two that differ, or without the old one', () => {
    const p = props();
    render(<DeviceVaultControl {...p} />);
    click('Change passphrase');
    type('Your current passphrase', LONG);
    type('New passphrase', 'short');
    click('Change the passphrase');
    expect(screen.getByRole('alert').textContent).toMatch(/at least 14 characters/);
    type('New passphrase', LONG);
    type('Repeat the new passphrase', `${LONG}!`);
    click('Change the passphrase');
    expect(screen.getByRole('alert').textContent).toBe('The two passphrases don’t match.');
    type('Repeat the new passphrase', LONG);
    type('Your current passphrase', '');
    click('Change the passphrase');
    expect(screen.getByRole('alert').textContent).toBe('Enter your current passphrase to confirm.');
    expect(p.onChangePassphrase).not.toHaveBeenCalled();
  });

  it('removes the passkey it was asked about, after proof', () => {
    const p = props();
    render(<DeviceVaultControl {...p} />);
    click('Remove the passkey iPhone');
    expect(document.body.textContent).toMatch(/Remove this passkey: iPhone/);
    type('Your current passphrase', LONG);
    click('Remove this passkey');
    expect(p.onRemovePasskey).toHaveBeenCalledWith('a', { passphrase: LONG });
  });

  it('closes the form when the app is done without an error, and keeps it open with one', () => {
    const p = props();
    const { rerender } = render(<DeviceVaultControl {...p} />);
    click('Add a passkey');
    rerender(<DeviceVaultControl {...p} working />);
    rerender(<DeviceVaultControl {...p} error="That passphrase doesn’t open the vault." />);
    expect(screen.getByRole('alert').textContent).toBe('That passphrase doesn’t open the vault.');
    expect(screen.getByLabelText('Your current passphrase')).toBeTruthy();
    rerender(<DeviceVaultControl {...p} working />);
    rerender(<DeviceVaultControl {...p} />);
    expect(screen.queryByLabelText('Your current passphrase')).toBeNull();
  });

  it('asks twice before erasing, and says what it takes and what it leaves', async () => {
    const p = props();
    render(<DeviceVaultControl {...p} />);
    click('Erase data on this device');
    expect(p.onErase).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { hidden: true });
    expect(dialog.textContent).toMatch(/can’t be undone/);
    expect(dialog.textContent).toMatch(/Anything saved elsewhere/);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Erase data', hidden: true }));
    });
    expect(p.onErase).toHaveBeenCalledOnce();
  });

  it('is busy while working, and offers no passkey on a device that cannot make one', () => {
    const { rerender } = render(<DeviceVaultControl {...props({ working: true })} />);
    for (const name of ['Lock now', 'Change passphrase', 'Add a passkey']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    rerender(<DeviceVaultControl {...props({ passkeyAvailable: false })} />);
    expect(screen.queryByRole('button', { name: 'Add a passkey' })).toBeNull();
  });
});
