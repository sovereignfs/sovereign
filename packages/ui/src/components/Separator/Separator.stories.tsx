import type { Meta, StoryObj } from '@storybook/react-vite';
import { Row } from '../Row/Row';
import { Stack } from '../Stack/Stack';
import { Separator } from './Separator';

const meta: Meta<typeof Separator> = {
  title: 'Components/Separator',
  component: Separator,
  parameters: { layout: 'padded' },
};
export default meta;
type Story = StoryObj<typeof Separator>;

export const Default: Story = {
  render: () => (
    <Stack>
      <span>Above</span>
      <Separator />
      <span>Below</span>
    </Stack>
  ),
};

export const Vertical: Story = {
  render: () => (
    <Row>
      <span>Edited today</span>
      <Separator orientation="vertical" />
      <span>3 pages</span>
    </Row>
  ),
};
