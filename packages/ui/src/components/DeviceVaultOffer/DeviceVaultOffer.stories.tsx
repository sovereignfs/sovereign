import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeviceVaultOffer } from './DeviceVaultOffer';

const meta = {
  title: 'Components/DeviceVaultOffer',
  component: DeviceVaultOffer,
  parameters: {
    docs: {
      description: {
        component:
          '“Open {app} with this device next time?”, shown once the vault is open with only a passphrase. It asks for the passphrase once more, since a passkey is a way back in that outlasts the lock. The vault is `DeviceVaultGate` in `@sovereignfs/pwa/client`.',
      },
    },
  },
  args: { appName: 'Notes', onAdd: () => undefined, onSkip: () => undefined },
} satisfies Meta<typeof DeviceVaultOffer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AfterAPassphrase: Story = {};

export const AfterAPasskeyFailed: Story = {
  args: {
    notice:
      'Locked with your passphrase, but the passkey wasn’t added. This passkey can’t open a vault. Use a passkey kept in iCloud Keychain or Google Password Manager.',
  },
};

export const Working: Story = { args: { working: true } };

export const WrongPassphrase: Story = {
  args: { error: 'That passphrase doesn’t open the vault.' },
};
