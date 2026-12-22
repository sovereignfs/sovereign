import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import { Select } from '../Select/Select';
import { FormDialog, type FormDialogProps } from './FormDialog';

function Demo({ fields, ...props }: Partial<FormDialogProps> & { fields?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>New list</Button>
      <FormDialog
        title="New list"
        submitLabel="Make the list"
        {...props}
        open={open}
        onClose={close}
        onSubmit={close}
      >
        {fields ?? (
          <FormField label="Name">{(field) => <Input {...field} autoComplete="off" />}</FormField>
        )}
      </FormDialog>
    </>
  );
}

const meta = {
  title: 'Components/FormDialog',
  component: Demo,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithEverything: Story = {
  args: {
    size: 'md',
    description: 'Everyone in the household sees it.',
    error: 'There is a list with this name already.',
    extraAction: <Button variant="ghost">Start from a template</Button>,
    fields: (
      <>
        <FormField label="Name">
          {(field) => <Input {...field} defaultValue="Groceries" />}
        </FormField>
        <FormField label="Shop" hint="Its aisles set the order.">
          {(field) => (
            <Select {...field}>
              <option>Any shop</option>
              <option>The market</option>
            </Select>
          )}
        </FormField>
      </>
    ),
  },
};
