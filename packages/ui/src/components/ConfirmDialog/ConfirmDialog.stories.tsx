import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { ConfirmDialog } from './ConfirmDialog';

function ConfirmDemo({
  destructive = false,
  error,
  pending = false,
}: {
  destructive?: boolean;
  error?: string;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={destructive ? 'destructive' : 'primary'} onClick={() => setOpen(true)}>
        {destructive ? 'Remove' : 'Publish'}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
        title={destructive ? 'Remove this app?' : 'Publish this page?'}
        message={
          destructive ? (
            <>
              <strong>Notes</strong> stops signing people in, and what it was given is taken back.
            </>
          ) : (
            'Everyone who can see the site will see it.'
          )
        }
        confirmLabel={destructive ? 'Remove' : 'Publish'}
        destructive={destructive}
        pending={pending}
        error={error}
      />
    </>
  );
}

const meta = {
  title: 'Components/ConfirmDialog',
  component: ConfirmDialog,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'A small confirm-or-cancel prompt as tall as its message, over any other overlay. It does not close itself: the caller closes it once the action settles.',
      },
    },
  },
  args: { open: false, onClose: () => {}, onConfirm: () => {}, title: '', message: '' },
} satisfies Meta<typeof ConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: () => <ConfirmDemo /> };
export const Destructive: Story = { render: () => <ConfirmDemo destructive /> };
export const WithError: Story = {
  render: () => <ConfirmDemo destructive error="That could not be done. Try again." />,
};

/** Asked from another dialog: Escape answers the question first, and focus goes back a step at a time. */
export const OverADialog: Story = {
  render: () => {
    function Demo() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Open the card</Button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Card" header="Card" size="md">
            <ConfirmDemo destructive />
          </Dialog>
        </>
      );
    }
    return <Demo />;
  },
};
