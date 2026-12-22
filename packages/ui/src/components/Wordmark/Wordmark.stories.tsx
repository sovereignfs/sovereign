import type { Meta, StoryObj } from '@storybook/react-vite';
import { Wordmark } from './Wordmark';

const meta = {
  title: 'Components/Wordmark',
  component: Wordmark,
  args: { name: 'Shopper', href: '#' },
} satisfies Meta<typeof Wordmark>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A mark that is not the name in lower case. */
export const OwnLetters: Story = { args: { name: 'Fjord Web', mark: 'fjord.' } };
