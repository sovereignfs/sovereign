import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from '../Card/Card';
import { Stack } from './Stack';

const meta = {
  title: 'Components/Stack',
  component: Stack,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Stack>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Stack>
      <Card>One</Card>
      <Card>Two</Card>
      <Card>Three</Card>
    </Stack>
  ),
};

export const Gaps: Story = {
  render: () => (
    <Stack gap="xl">
      {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((gap) => (
        <Stack key={gap} gap={gap}>
          <Card padding="sm">{gap}</Card>
          <Card padding="sm">{gap}</Card>
        </Stack>
      ))}
    </Stack>
  ),
};

export const AsAList: Story = {
  render: () => (
    <Stack as="ul" gap="sm">
      <li>Milk</li>
      <li>Bread</li>
    </Stack>
  ),
};
