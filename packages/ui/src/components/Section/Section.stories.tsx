import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { Stack } from '../Stack/Stack';
import { Section } from './Section';

const meta = {
  title: 'Components/Section',
  component: Section,
  parameters: { layout: 'padded' },
  args: { title: 'Devices' },
} satisfies Meta<typeof Section>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { children: <p style={{ margin: 0 }}>Its content, spaced under the heading.</p> },
};

export const WithDescriptionAndAction: Story = {
  args: {
    description: 'Devices that can sign in to this account.',
    action: (
      <Button size="sm" variant="secondary">
        Sign out everywhere
      </Button>
    ),
    children: <p style={{ margin: 0 }}>Two devices.</p>,
  },
};

export const DividedOnAPage: Story = {
  render: () => (
    <Stack gap="xl">
      <Section title="Name" divided>
        <p style={{ margin: 0 }}>Sovereign</p>
      </Section>
      <Section title="Sign-up" divided>
        <p style={{ margin: 0 }}>Only people I invite</p>
      </Section>
    </Stack>
  ),
};
