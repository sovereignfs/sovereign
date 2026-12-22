import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import { Row } from './Row';

const meta = {
  title: 'Components/Row',
  component: Row,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Row>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Row>
      <Button>Save</Button>
      <Button variant="secondary">Cancel</Button>
    </Row>
  ),
};

export const Between: Story = {
  render: () => (
    <Row justify="between">
      <strong>Invitations</strong>
      <Button size="sm">Invite</Button>
    </Row>
  ),
};

export const BesideALabelledField: Story = {
  render: () => (
    <Row align="end" wrap={false}>
      <FormField label="Email address">{(field) => <Input {...field} type="email" />}</FormField>
      <Button>Invite</Button>
    </Row>
  ),
};

export const WrapsWhenNarrow: Story = {
  render: () => (
    <div style={{ width: 220 }}>
      <Row>
        <Button>Save changes</Button>
        <Button variant="secondary">Use the default</Button>
      </Row>
    </div>
  ),
};
