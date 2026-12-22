import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { ToastProvider, useToast } from './Toast';

const meta = {
  title: 'Components/Toast',
  component: ToastProvider,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Fixed top-right notification stack on desktop; floats bottom-center on mobile (<=768px), clearing any mobile footer/tab bar and the home-indicator safe area. Use `<ToastProvider>` at the app root and `useToast()` to imperatively show toasts. Each toast has a leading status icon matched to its category. Switch the viewport toolbar to a mobile width to see the bottom-center placement.',
      },
    },
  },
  args: {
    children: null,
  },
} satisfies Meta<typeof ToastProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

// ---------------------------------------------------------------------------

function ToastTrigger({ category, label }: { category: string; label: string }) {
  const { show } = useToast();
  return (
    <Button
      variant="secondary"
      onClick={() =>
        show({
          title: label,
          message: `This is a ${category} toast notification.`,
          category,
        })
      }
    >
      {label}
    </Button>
  );
}

/** All toast categories — each button fires a toast with the matching leading icon. */
export const AllCategories: Story = {
  render: (_args) => (
    <ToastProvider>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          alignItems: 'flex-start',
        }}
      >
        <ToastTrigger category="info" label="Info toast" />
        <ToastTrigger category="success" label="Success toast" />
        <ToastTrigger category="warning" label="Warning toast" />
        <ToastTrigger category="error" label="Error toast" />
        <ToastTrigger category="security" label="Security toast" />
        <ToastTrigger category="announcement" label="Announcement toast" />
      </div>
    </ToastProvider>
  ),
};

/** Toast with no body — title only. */
export const TitleOnly: Story = {
  render: (_args) => {
    function Trigger() {
      const { show } = useToast();
      return (
        <Button
          variant="secondary"
          onClick={() => show({ title: 'Session expires in 5 minutes', category: 'warning' })}
        >
          Show title-only toast
        </Button>
      );
    }
    return (
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
  },
};

/** Persistent toast — pass `duration: 0` to disable auto-dismiss. */
export const Persistent: Story = {
  render: (_args) => {
    function Trigger() {
      const { show } = useToast();
      return (
        <Button
          variant="secondary"
          onClick={() =>
            show({
              title: 'Maintenance mode active',
              message: 'Platform is in read-only mode. Dismiss when resolved.',
              category: 'error',
              duration: 0,
            })
          }
        >
          Show persistent toast
        </Button>
      );
    }
    return (
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
  },
};

/** Multiple toasts stack vertically below the first. */
export const Stacked: Story = {
  render: (_args) => {
    function Trigger() {
      const { show } = useToast();
      const [fired, setFired] = useState(false);
      return (
        <Button
          variant="secondary"
          disabled={fired}
          onClick={() => {
            show({ title: 'Plugin installed', category: 'success' });
            show({
              title: 'License warning',
              message: 'Expires in 3 days.',
              category: 'warning',
            });
            show({ title: 'Backup failed', message: 'Check storage quota.', category: 'error' });
            setFired(true);
          }}
        >
          Fire 3 toasts
        </Button>
      );
    }
    return (
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
  },
};

/** One thing to do about it. It stays a little longer, and waits while the pointer or focus is on it. */
export const WithAction: Story = {
  render: (_args) => {
    function Trigger() {
      const { show } = useToast();
      return (
        <Button
          variant="secondary"
          onClick={() =>
            show({
              title: 'List deleted',
              message: 'Groceries and its 12 items.',
              category: 'success',
              action: { label: 'Undo', onClick: () => show({ title: 'List is back' }) },
            })
          }
        >
          Delete the list
        </Button>
      );
    }
    return (
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
  },
};
