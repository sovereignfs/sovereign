// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeviceVaultUnlock, type DeviceVaultUnlockProps } from '../DeviceVaultUnlock';

afterEach(cleanup);

const props = (more: Partial<DeviceVaultUnlockProps> = {}): DeviceVaultUnlockProps => ({
  appName: 'Notes',
  passkeyAvailable: true,
  onUnlockWithPasskey: vi.fn(),
  onUnlockWithPassphrase: vi.fn(),
  ...more,
});

describe('DeviceVaultUnlock', () => {
  it('is a button for the passkey, called only by a tap', () => {
    const p = props();
    render(<DeviceVaultUnlock {...p} />);
    expect(screen.getByRole('region', { name: 'Notes is locked' })).toBeTruthy();
    expect(p.onUnlockWithPasskey).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(p.onUnlockWithPasskey).toHaveBeenCalledOnce();
  });

  it('turns to the passphrase on request, and back', () => {
    const p = props();
    render(<DeviceVaultUnlock {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use your passphrase' }));
    expect(screen.getByLabelText('Passphrase').getAttribute('autocomplete')).toBe(
      'current-password',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use your passkey' }));
    expect(screen.queryByLabelText('Passphrase')).toBeNull();
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeTruthy();
  });

  it('sends the passphrase as typed, and nothing when it is empty', () => {
    const p = props();
    render(<DeviceVaultUnlock {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use your passphrase' }));
    const unlock = screen.getByRole('button', { name: 'Unlock' }) as HTMLButtonElement;
    expect(unlock.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Passphrase'), { target: { value: ' spaced words ' } });
    fireEvent.click(unlock);
    expect(p.onUnlockWithPassphrase).toHaveBeenCalledWith(' spaced words ');
  });

  it('asks only for the passphrase when there is no passkey to use', () => {
    render(<DeviceVaultUnlock {...props({ passkeyAvailable: false })} />);
    expect(screen.getByLabelText('Passphrase')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Use your passkey' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use your passphrase' })).toBeNull();
  });

  it('shows the app’s words for a failure, tied to the field, and is busy while working', () => {
    const { rerender } = render(
      <DeviceVaultUnlock
        {...props({ passkeyAvailable: false, error: 'That passphrase doesn’t open the vault.' })}
      />,
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('That passphrase doesn’t open the vault.');
    expect(screen.getByLabelText('Passphrase').getAttribute('aria-describedby')).toContain(
      alert.id,
    );
    rerender(<DeviceVaultUnlock {...props({ working: true })} />);
    expect((screen.getByRole('button', { name: 'Unlocking…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
