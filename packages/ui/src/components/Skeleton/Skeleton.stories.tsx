import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from '../Card/Card';
import { Row } from '../Row/Row';
import { Stack } from '../Stack/Stack';
import { Skeleton } from './Skeleton';

const meta: Meta<typeof Skeleton> = {
  title: 'Components/Skeleton',
  component: Skeleton,
  parameters: { layout: 'padded' },
};
export default meta;
type Story = StoryObj<typeof Skeleton>;

export const Default: Story = { args: { height: 120 } };
export const Text: Story = { args: { shape: 'text', lines: 3 } };
export const Circle: Story = { args: { shape: 'circle' } };

/** The shapes of the card that is on its way, in the card itself. */
export const InACard: Story = {
  render: () => (
    <Card>
      <div aria-busy="true" aria-label="Loading the person">
        <Row gap="md" wrap={false}>
          <Skeleton shape="circle" />
          <Stack gap="xs">
            <Skeleton shape="text" width={160} />
            <Skeleton shape="text" width={220} />
          </Stack>
        </Row>
      </div>
    </Card>
  ),
};
