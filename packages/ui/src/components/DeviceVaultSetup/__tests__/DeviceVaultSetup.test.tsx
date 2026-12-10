// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeviceVaultSetup } from '../DeviceVaultSetup';

afterEach(cleanup);

const LONG = 'a passphrase long enough';

function fill(passphrase: string, repeat = passphrase) {
  fireEvent.change(screen.getByLabelText('Passphrase'), { target: { value: passphrase } });
  fireEvent.change(screen.getByLabelText('Repeat the passphrase'), { target: { value: repeat } });
  fireEvent.click(screen.getByRole('button', { name: 'Lock on this device' }));
}

describe('DeviceVaultSetup', () => {
  it('says what locking does, in the app’s name, and what losing both ways in costs', () => {
    render(<DeviceVaultSetup appName="Notes" onCreate={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Lock Notes on this device' })).toBeTruthy();
    expect(document.body.textContent).toMatch(/can’t be recovered/);
  });

  it('hands over the passphrase, and the wish for a passkey, once they agree and are long enough', () => {
    const onCreate = vi.fn();
    render(<DeviceVaultSetup appName="Notes" onCreate={onCreate} />);
    fill(LONG);
    expect(onCreate).toHaveBeenCalledWith({ passphrase: LONG, withPasskey: true });
  });

  it('lets the person leave the passkey out, and offers none on a device that cannot make one', () => {
    const onCreate = vi.fn();
    const { rerender } = render(<DeviceVaultSetup appName="Notes" onCreate={onCreate} />);
    fireEvent.click(screen.getByRole('checkbox'));
    fill(LONG);
    expect(onCreate).toHaveBeenLastCalledWith({ passphrase: LONG, withPasskey: false });
    rerender(<DeviceVaultSetup appName="Notes" passkeyAvailable={false} onCreate={onCreate} />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    fill(LONG);
    expect(onCreate).toHaveBeenLastCalledWith({ passphrase: LONG, withPasskey: false });
  });

  it('says a short passphrase is short, and two that differ differ, and sends neither', () => {
    const onCreate = vi.fn();
    render(<DeviceVaultSetup appName="Notes" onCreate={onCreate} />);
    fill('too short');
    expect(screen.getByRole('alert').textContent).toBe(
      'The passphrase needs at least 14 characters.',
    );
    fill(LONG, `${LONG}!`);
    expect(screen.getByRole('alert').textContent).toBe('The two passphrases don’t match.');
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('counts characters as people do', () => {
    const onCreate = vi.fn();
    render(<DeviceVaultSetup appName="Notes" onCreate={onCreate} />);
    fill('😀'.repeat(14));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it('shows the app’s own words for a failure, and is busy while working', () => {
    const { rerender } = render(
      <DeviceVaultSetup
        appName="Notes"
        error="This passkey can’t open a vault."
        onCreate={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toBe('This passkey can’t open a vault.');
    rerender(<DeviceVaultSetup appName="Notes" working onCreate={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Setting up…' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Passphrase') as HTMLInputElement).disabled).toBe(true);
  });

  it('asks for the passphrase as a new one, never offering to fill an old one in', () => {
    render(<DeviceVaultSetup appName="Notes" onCreate={vi.fn()} />);
    expect(screen.getByLabelText('Passphrase').getAttribute('autocomplete')).toBe('new-password');
    expect(screen.getByLabelText('Passphrase').getAttribute('type')).toBe('password');
  });
});
