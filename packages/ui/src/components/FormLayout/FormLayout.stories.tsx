import type { Meta, StoryObj } from '@storybook/react-vite';
import { Alert } from '../Alert/Alert';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { Grid } from '../Grid/Grid';
import { Input } from '../Input/Input';
import { FormLayout } from './FormLayout';

const meta = {
  title: 'Components/FormLayout',
  component: FormLayout,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof FormLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    onSubmit: (event) => event.preventDefault(),
    actions: <Button type="submit">Save name</Button>,
    children: (
      <FormField label="Name" hint="Shown on the sign-in page.">
        {(field) => <Input {...field} defaultValue="Sovereign" />}
      </FormField>
    ),
  },
};

export const FieldsSideBySideWithAMessage: Story = {
  args: {
    onSubmit: (event) => event.preventDefault(),
    actions: (
      <>
        <Button type="submit">Save</Button>
        <Button variant="secondary">Use the default</Button>
      </>
    ),
    message: <Alert variant="success">Saved.</Alert>,
    children: (
      <Grid>
        <FormField label="Mail server">{(field) => <Input {...field} />}</FormField>
        <FormField label="Port">{(field) => <Input {...field} inputMode="numeric" />}</FormField>
      </Grid>
    ),
  },
};
