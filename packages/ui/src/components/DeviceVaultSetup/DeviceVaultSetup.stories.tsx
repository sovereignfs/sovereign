import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeviceVaultSetup } from './DeviceVaultSetup';

const meta = {
  title: 'Components/DeviceVaultSetup',
  component: DeviceVaultSetup,
  parameters: {
    docs: {
      description: {
        component:
          '“Lock {app} on this device”: the passphrase that is the way back in, and whether to also open with this device’s passkey. It takes the input and calls `onCreate`; the vault is `useDeviceVault` in `@sovereignfs/pwa/client`.',
      },
    },
  },
  args: { appName: 'Notes', onCreate: () => undefined },
} satisfies Meta<typeof DeviceVaultSetup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoPasskeyOnThisDevice: Story = { args: { passkeyAvailable: false } };

export const Working: Story = { args: { working: true } };

export const Refused: Story = {
  args: {
    error:
      'This passkey can’t open a vault. Use a passkey kept in iCloud Keychain or Google Password Manager.',
  },
};
