// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DeviceVaultGate, DeviceVaultSettings, useDeviceVault } from '../client';
import { deviceVault } from '../device-vault/index';

// Next renders a client component on the server too, where there is no window, no navigator.credentials and no indexedDB.
describe('the device vault on a server', () => {
  it('has no browser global to find', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof indexedDB).toBe('undefined');
  });

  it('is made without reading one, and says it cannot do what needs one', async () => {
    const vault = deviceVault({ appId: 'notes', appName: 'Notes' });
    expect(vault.isUnlocked()).toBe(false);
    expect(await vault.capabilities()).toEqual({ webauthn: false, platformAuthenticator: false });
    await expect(vault.exists()).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('renders a gate as nothing, its children included, without throwing', () => {
    expect(
      renderToString(
        <DeviceVaultGate appId="notes" appName="Notes">
          <p>The notes</p>
        </DeviceVaultGate>,
      ),
    ).toBe('');
  });

  it('renders the settings of a gate as nothing too', () => {
    function Page() {
      const { state } = useDeviceVault({ appId: 'notes', appName: 'Notes' });
      return <p>{state}</p>;
    }
    expect(renderToString(<Page />)).toContain('checking');
    expect(
      renderToString(
        <DeviceVaultGate appId="notes" appName="Notes">
          <DeviceVaultSettings appName="Notes" />
        </DeviceVaultGate>,
      ),
    ).toBe('');
  });
});
