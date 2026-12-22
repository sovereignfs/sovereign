import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { Icon } from '../Icon/Icon';
import { Input } from '../Input/Input';
import { InputGroup } from './InputGroup';

const meta: Meta<typeof InputGroup> = {
  title: 'Components/InputGroup',
  component: InputGroup,
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof InputGroup>;

export const WithAnIcon: Story = {
  args: {
    start: <Icon name="search" size="sm" aria-hidden />,
    children: <Input type="search" aria-label="Search" placeholder="Search" />,
  },
};

export const WithAUnit: Story = {
  args: { end: 'kg', children: <Input inputMode="decimal" aria-label="Weight in kg" /> },
};

export const WithAButton: Story = {
  args: {
    start: 'https://',
    children: <Input aria-label="Address" defaultValue="notes.example.com" />,
    end: (
      <Button size="sm" variant="ghost">
        Copy
      </Button>
    ),
  },
};

export const Wrong: Story = {
  render: () => (
    <FormField label="Weight in kg" error="Give a weight">
      {(field) => (
        <InputGroup end="kg">
          <Input {...field} />
        </InputGroup>
      )}
    </FormField>
  ),
};

export const Disabled: Story = {
  args: { end: 'kg', children: <Input aria-label="Weight in kg" defaultValue="72" disabled /> },
};
