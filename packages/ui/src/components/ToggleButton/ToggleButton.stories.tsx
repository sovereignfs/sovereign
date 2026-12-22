import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Icon } from '../Icon/Icon';
import { ToggleButton, type ToggleButtonProps } from './ToggleButton';
import { ToggleButtonGroup } from './ToggleButtonGroup';

function Held(props: Omit<ToggleButtonProps, 'onPressedChange'>) {
  const [pressed, setPressed] = useState(props.pressed);
  return <ToggleButton {...props} pressed={pressed} onPressedChange={setPressed} />;
}

const meta: Meta<typeof Held> = {
  title: 'Components/ToggleButton',
  component: Held,
  args: { pressed: false, children: 'Only mine' },
};
export default meta;
type Story = StoryObj<typeof Held>;

export const Off: Story = {};
export const On: Story = { args: { pressed: true } };
export const OnlyAnIcon: Story = {
  args: {
    pressed: true,
    variant: 'ghost',
    iconOnly: true,
    'aria-label': 'Notify me',
    children: <Icon name="bell" size="sm" aria-hidden />,
  },
};
export const Disabled: Story = { args: { pressed: true, disabled: true } };

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => ({
  label,
  value: label.toLowerCase(),
}));

function Days() {
  const [days, setDays] = useState(['mon', 'thu']);
  return (
    <ToggleButtonGroup
      value={days}
      onChange={setDays}
      options={DAYS}
      size="sm"
      aria-label="Repeat on"
    />
  );
}
export const Group: Story = { render: () => <Days /> };
