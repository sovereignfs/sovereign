// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceVaultGate, DeviceVaultSettings, useDeviceVaultContext } from '../client';
import { memoryStorage } from '../device-vault/storage';
import { PASSPHRASE, fakePage, fakePasskeys } from '../device-vault/__tests__/helpers';

beforeEach(() => {
  // jsdom has no WebCrypto of its own, nor a passkey; a test gives the page what a browser would.
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(globalThis, 'PublicKeyCredential');
  Reflect.deleteProperty(navigator, 'credentials');
});

function setUp(options: { passkeys?: boolean; mode?: 'create' | 'get' | 'none' } = {}) {
  const passkeys = fakePasskeys(options.mode ?? 'create');
  const page = fakePage();
  if (options.passkeys !== false) {
    Object.defineProperty(globalThis, 'PublicKeyCredential', {
      // A browser's `PublicKeyCredential` is a function with static methods; the code checks for one.
      value: Object.assign(function PublicKeyCredential() {}, {
        isUserVerifyingPlatformAuthenticatorAvailable: () => Promise.resolve(true),
      }),
      configurable: true,
    });
    Object.defineProperty(navigator, 'credentials', {
      value: passkeys.credentials,
      configurable: true,
    });
  }
  const gate = {
    appId: 'notes',
    appName: 'Notes',
    storage: memoryStorage(),
    credentials: passkeys.credentials,
    environment: page.environment,
    now: page.now,
    rpId: 'notes.example.test',
  };
  return { gate, passkeys, page };
}

function Inside() {
  const { vault, lock } = useDeviceVaultContext();
  const [shown, setShown] = useState('');
  return (
    <div>
      <p>The notes</p>
      <p data-testid="shown">{shown}</p>
      <button onClick={() => void vault.put('n', 'kept').then(() => setShown('saved'))}>
        Save
      </button>
      <button
        onClick={() => void vault.get<string>('n').then((value) => setShown(value ?? 'nothing'))}
      >
        Read
      </button>
      <button onClick={lock}>Lock it</button>
    </div>
  );
}

const create = async (passphrase = PASSPHRASE, withPasskey = false) => {
  await screen.findByRole('region', { name: 'Lock Notes on this device' });
  fireEvent.change(screen.getByLabelText('Passphrase'), { target: { value: passphrase } });
  fireEvent.change(screen.getByLabelText('Repeat the passphrase'), {
    target: { value: passphrase },
  });
  const box = screen.queryByRole('checkbox') as HTMLInputElement | null;
  if (box && box.checked !== withPasskey) fireEvent.click(box);
  fireEvent.click(screen.getByRole('button', { name: 'Lock on this device' }));
};

describe('DeviceVaultGate', () => {
  it('asks a device with no vault to set one up, and shows the children only once it exists', async () => {
    const { gate } = setUp();
    render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create();
    expect(await screen.findByText('The notes')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Lock Notes on this device' })).toBeNull();
  });

  it('takes the children away when it locks, and asks again; the passphrase opens it and the data is there', async () => {
    const { gate } = setUp({ passkeys: false });
    render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create();
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByTestId('shown').textContent).toBe('saved'));
    fireEvent.click(screen.getByRole('button', { name: 'Lock it' }));
    expect(screen.queryByText('The notes')).toBeNull();
    expect(await screen.findByRole('region', { name: 'Notes is locked' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Passphrase'), { target: { value: PASSPHRASE } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Read' }));
    await waitFor(() => expect(screen.getByTestId('shown').textContent).toBe('kept'));
  });

  it('says in the app’s words that a passphrase is wrong, and stays locked', async () => {
    const { gate } = setUp({ passkeys: false });
    render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create();
    fireEvent.click(await screen.findByRole('button', { name: 'Lock it' }));
    fireEvent.change(await screen.findByLabelText('Passphrase'), {
      target: { value: 'not the passphrase at all' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'That passphrase doesn’t open the vault.',
    );
    expect(screen.queryByText('The notes')).toBeNull();
  });

  it('opens with the passkey from a tap, and a refusal leaves the button and says so', async () => {
    const { gate, passkeys } = setUp();
    render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, true);
    fireEvent.click(await screen.findByRole('button', { name: 'Lock it' }));
    await screen.findByRole('region', { name: 'Notes is locked' });
    expect(passkeys.calls.get).toHaveLength(0);
    passkeys.state.cancelNext = true;
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The passkey wasn’t used.');
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('The notes')).toBeTruthy();
  });

  it('asks for the passkey on its own only when told to, once, and says nothing if it is refused', async () => {
    const { gate, passkeys } = setUp();
    const first = render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, true);
    await screen.findByText('The notes');
    first.unmount();

    passkeys.state.cancelNext = true;
    render(
      <DeviceVaultGate {...gate} tryPasskeyFirst>
        <Inside />
      </DeviceVaultGate>,
    );
    await screen.findByRole('region', { name: 'Notes is locked' });
    await waitFor(() => expect(passkeys.calls.get).toHaveLength(1));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeTruthy();
  });

  it('asks for the passkey on its own once for a page, not again after a lock', async () => {
    const { gate, passkeys } = setUp();
    const first = render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, true);
    await screen.findByText('The notes');
    first.unmount();

    passkeys.state.cancelNext = true;
    render(
      <DeviceVaultGate {...gate} tryPasskeyFirst>
        <Inside />
      </DeviceVaultGate>,
    );
    await screen.findByRole('region', { name: 'Notes is locked' });
    await waitFor(() => expect(passkeys.calls.get).toHaveLength(1));
    // The person taps Unlock, then locks it themselves: no sheet comes up on its own.
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lock it' }));
    await screen.findByRole('region', { name: 'Notes is locked' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(passkeys.calls.get).toHaveLength(2);
  });

  it('does not ask for a passkey on its own unless told to', async () => {
    const { gate, passkeys } = setUp();
    const first = render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, true);
    await screen.findByText('The notes');
    first.unmount();
    render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await screen.findByRole('region', { name: 'Notes is locked' });
    expect(passkeys.calls.get).toHaveLength(0);
  });

  it('locks when the page is gone: its key is dropped with it', async () => {
    const { gate, page } = setUp();
    const view = render(
      <DeviceVaultGate {...gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create();
    await screen.findByText('The notes');
    expect(page.listeners()).toBe(2);
    view.unmount();
    expect(page.listeners()).toBe(0);
  });

  it('says plainly where a browser cannot keep an encrypted store, or shows what the app gave instead', async () => {
    const { gate } = setUp();
    const { storage: _storage, ...withoutStorage } = gate;
    const first = render(
      <DeviceVaultGate {...withoutStorage}>
        <Inside />
      </DeviceVaultGate>,
    );
    expect((await screen.findByRole('status')).textContent).toBe(
      'This browser can’t lock Notes on this device.',
    );
    expect(screen.queryByText('The notes')).toBeNull();
    first.unmount();
    render(
      <DeviceVaultGate {...withoutStorage} unsupported={<p>Without a lock.</p>}>
        <Inside />
      </DeviceVaultGate>,
    );
    expect(await screen.findByText('Without a lock.')).toBeTruthy();
  });
});

describe('the offer of a passkey', () => {
  const lockedWithoutPasskey = async () => {
    const set = setUp();
    render(
      <DeviceVaultGate {...set.gate}>
        <Inside />
        <DeviceVaultSettings appName="Notes" />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, false);
    fireEvent.click(await screen.findByRole('button', { name: 'Lock it' }));
    await screen.findByRole('region', { name: 'Notes is locked' });
    return set;
  };
  const unlockWithPassphrase = async (passphrase = PASSPHRASE) => {
    fireEvent.change(await screen.findByLabelText('Passphrase'), { target: { value: passphrase } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
  };

  it('comes after the passphrase has opened a vault with no passkey, before the children', async () => {
    await lockedWithoutPasskey();
    await unlockWithPassphrase();
    expect(await screen.findByRole('region', { name: 'Open Notes with this device' })).toBeTruthy();
    expect(screen.queryByText('The notes')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(await screen.findByText('The notes')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Open Notes with this device' })).toBeNull();
  });

  it('adds the passkey with the passphrase once more, and then the vault opens by it', async () => {
    const { passkeys } = await lockedWithoutPasskey();
    await unlockWithPassphrase();
    fireEvent.change(await screen.findByLabelText('Your passphrase, once more'), {
      target: { value: PASSPHRASE },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }));
    expect(await screen.findByText('The notes')).toBeTruthy();
    expect(passkeys.calls.create).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Lock it' }));
    await screen.findByRole('region', { name: 'Notes is locked' });
    expect(screen.getByRole('button', { name: 'Use your passphrase' })).toBeTruthy();
  });

  it('says a wrong passphrase there, and stays', async () => {
    await lockedWithoutPasskey();
    await unlockWithPassphrase();
    fireEvent.change(await screen.findByLabelText('Your passphrase, once more'), {
      target: { value: 'not the passphrase at all' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'That passphrase doesn’t open the vault.',
    );
    expect(screen.queryByText('The notes')).toBeNull();
    // Leaving it does not leave the refusal for the settings page to show.
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    await screen.findByText('The notes');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is not made to a device that cannot make a passkey', async () => {
    const set = setUp({ passkeys: false });
    render(
      <DeviceVaultGate {...set.gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create();
    fireEvent.click(await screen.findByRole('button', { name: 'Lock it' }));
    await unlockWithPassphrase();
    expect(await screen.findByText('The notes')).toBeTruthy();
  });

  it('tells a person, as the vault opens, that the passkey they asked for was not added', async () => {
    const set = setUp({ mode: 'none' });
    render(
      <DeviceVaultGate {...set.gate}>
        <Inside />
        <DeviceVaultSettings appName="Notes" />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, true);
    const status = await screen.findByRole('status');
    expect(status.textContent).toMatch(/passkey wasn’t added/);
    expect(status.textContent).toMatch(/iCloud Keychain or Google Password Manager/);
    expect(screen.queryByText('The notes')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(await screen.findByText('The notes')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('is not made to a person who chose to have no passkey', async () => {
    const set = setUp();
    render(
      <DeviceVaultGate {...set.gate}>
        <Inside />
      </DeviceVaultGate>,
    );
    await create(PASSPHRASE, false);
    expect(await screen.findByText('The notes')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Open Notes with this device' })).toBeNull();
  });
});

describe('DeviceVaultSettings', () => {
  it('shows the passkeys and adds one after the passphrase, and erasing starts over', async () => {
    const { gate } = setUp();
    render(
      <DeviceVaultGate {...gate}>
        <DeviceVaultSettings appName="Notes" />
      </DeviceVaultGate>,
    );
    await create();
    await screen.findByRole('region', { name: 'Lock on this device' });
    expect(screen.queryByRole('list', { name: 'Passkeys' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'iPad' } });
    fireEvent.change(screen.getByLabelText('Your current passphrase'), {
      target: { value: PASSPHRASE },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }));
    const list = await screen.findByRole('list', { name: 'Passkeys' });
    expect(list.textContent).toMatch(/iPad/);
    // The list is read before the call is over: the form closes when it is.
    await waitFor(() => expect(screen.queryByLabelText('Your current passphrase')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Erase data on this device' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Erase data', hidden: true }));
    });
    expect(await screen.findByRole('region', { name: 'Lock Notes on this device' })).toBeTruthy();
  });

  it('shows a wrong passphrase where the person is looking, and keeps the form', async () => {
    const { gate } = setUp();
    render(
      <DeviceVaultGate {...gate}>
        <DeviceVaultSettings appName="Notes" />
      </DeviceVaultGate>,
    );
    await create();
    await screen.findByRole('region', { name: 'Lock on this device' });
    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }));
    fireEvent.change(screen.getByLabelText('Your current passphrase'), {
      target: { value: 'not the passphrase at all' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'That passphrase doesn’t open the vault.',
    );
    expect(screen.getByLabelText('Your current passphrase')).toBeTruthy();
  });

  it('is used inside a gate', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<DeviceVaultSettings appName="Notes" />)).toThrow(
      /inside a DeviceVaultGate/,
    );
    quiet.mockRestore();
  });
});
