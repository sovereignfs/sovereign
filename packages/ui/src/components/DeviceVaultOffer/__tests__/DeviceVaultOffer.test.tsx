// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeviceVaultOffer } from '../DeviceVaultOffer';

afterEach(cleanup);

describe('DeviceVaultOffer', () => {
  it('offers a passkey in the app’s name and says the passphrase still works', () => {
    render(<DeviceVaultOffer appName="Notes" onAdd={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Open Notes with this device' })).toBeTruthy();
    expect(document.body.textContent).toMatch(/The passphrase still works/);
  });

  it('adds nothing without the passphrase, and sends it as typed', () => {
    const onAdd = vi.fn();
    render(<DeviceVaultOffer appName="Notes" onAdd={onAdd} onSkip={vi.fn()} />);
    const add = screen.getByRole('button', { name: 'Add a passkey' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Your passphrase, once more'), {
      target: { value: ' spaced words ' },
    });
    fireEvent.click(add);
    expect(onAdd).toHaveBeenCalledWith(' spaced words ');
  });

  it('goes on without a passkey when asked', () => {
    const onSkip = vi.fn();
    render(<DeviceVaultOffer appName="Notes" onAdd={vi.fn()} onSkip={onSkip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onSkip).toHaveBeenCalledOnce();
  });

  it('tells a person why a passkey was not added, apart from a wrong passphrase', () => {
    render(
      <DeviceVaultOffer
        appName="Notes"
        notice="The passkey wasn’t added."
        error="That passphrase doesn’t open the vault."
        onAdd={vi.fn()}
        onSkip={vi.fn()}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('The passkey wasn’t added.');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('That passphrase doesn’t open the vault.');
    expect(
      screen.getByLabelText('Your passphrase, once more').getAttribute('aria-describedby'),
    ).toContain(alert.id);
  });

  it('is busy while working', () => {
    render(<DeviceVaultOffer appName="Notes" working onAdd={vi.fn()} onSkip={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Adding…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Not now' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
