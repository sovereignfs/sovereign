import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeviceVaultControl } from './DeviceVaultControl';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 10);

const meta = {
  title: 'Components/DeviceVaultControl',
  component: DeviceVaultControl,
  parameters: {
    docs: {
      description: {
        component:
          '“Lock on this device”, for an app’s settings: the passkeys that open the vault, a new passkey, a new passphrase, locking now and erasing. Each change asks the person to prove it again. The vault is `useDeviceVault` in `@sovereignfs/pwa/client`.',
      },
    },
  },
  args: {
    appName: 'Notes',
    passkeys: [
      { id: 'a', name: 'iPhone', addedAt: NOW - 20 * DAY, lastUsedAt: NOW },
      { id: 'b', name: 'iPad', addedAt: NOW - 3 * DAY },
    ],
    onAddPasskey: () => undefined,
    onRemovePasskey: () => undefined,
    onChangePassphrase: () => undefined,
    onLockNow: () => undefined,
    onErase: () => undefined,
  },
} satisfies Meta<typeof DeviceVaultControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithPasskeys: Story = {};

export const PassphraseOnly: Story = { args: { passkeys: [] } };

export const NoPasskeyOnThisDevice: Story = { args: { passkeys: [], passkeyAvailable: false } };

export const Working: Story = { args: { working: true } };

export const Refused: Story = { args: { error: 'That passphrase doesn’t open the vault.' } };
