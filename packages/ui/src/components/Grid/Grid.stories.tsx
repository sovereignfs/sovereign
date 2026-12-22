import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from '../Card/Card';
import { Grid } from './Grid';

const meta = {
  title: 'Components/Grid',
  component: Grid,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Grid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Grid>
      <Card>One</Card>
      <Card>Two</Card>
      <Card>Three</Card>
      <Card>Four</Card>
    </Grid>
  ),
};

export const AsManyAsFit: Story = {
  render: () => (
    <Grid as="ul" columns="auto">
      {['Accounts', 'Apps', 'Invites', 'Settings', 'Data'].map((name) => (
        <Card as="li" key={name}>
          {name}
        </Card>
      ))}
    </Grid>
  ),
};

/** Below 768px a numbered grid is one column. */
export const OnAPhone: Story = {
  ...Default,
  globals: { viewport: { value: 'mobile1' } },
};
