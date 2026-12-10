import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeviceVaultUnlock } from './DeviceVaultUnlock';

const meta = {
  title: 'Components/DeviceVaultUnlock',
  component: DeviceVaultUnlock,
  parameters: {
    docs: {
      description: {
        component:
          '“{app} is locked”: an Unlock button for the passkey, and “Use your passphrase”. It is a button because a browser lets a page ask for a passkey only after a tap. The vault is `DeviceVaultGate` in `@sovereignfs/pwa/client`.',
      },
    },
  },
  args: {
    appName: 'Notes',
    passkeyAvailable: true,
    onUnlockWithPasskey: () => undefined,
    onUnlockWithPassphrase: () => undefined,
  },
} satisfies Meta<typeof DeviceVaultUnlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithPasskey: Story = {};

export const PassphraseOnly: Story = { args: { passkeyAvailable: false } };

export const Working: Story = { args: { working: true } };

export const WrongPassphrase: Story = {
  args: { passkeyAvailable: false, error: 'That passphrase doesn’t open the vault.' },
};

export const PasskeyCancelled: Story = { args: { error: 'The passkey wasn’t used.' } };
