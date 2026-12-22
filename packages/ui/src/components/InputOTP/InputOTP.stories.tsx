import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { InputOTP, type InputOTPProps } from './InputOTP';

function Held(props: Omit<InputOTPProps, 'onChange'>) {
  const [value, setValue] = useState(props.value);
  return <InputOTP {...props} value={value} onChange={setValue} />;
}

const meta: Meta<typeof Held> = {
  title: 'Components/InputOTP',
  component: Held,
  args: { value: '', 'aria-label': 'Code from your app' },
};
export default meta;
type Story = StoryObj<typeof Held>;

export const Empty: Story = {};
export const PartlyTyped: Story = { args: { value: '482' } };
export const Wrong: Story = { args: { value: '482913', 'aria-invalid': true } };
export const Disabled: Story = { args: { value: '482913', disabled: true } };
export const Large: Story = {
  args: { size: 'lg', value: '48' },
  decorators: [
    (Story) => (
      <div style={{ width: 336 }}>
        <Story />
      </div>
    ),
  ],
};
