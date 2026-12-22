import type { Meta, StoryObj } from '@storybook/react-vite';
import { NavigationMenu } from './NavigationMenu';

const meta = {
  title: 'Components/NavigationMenu',
  component: NavigationMenu,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A site’s sections in a row, each a link or a button that opens a panel. For a wide screen. Once one panel is open, the pointer opens the next by passing over it. The left and right arrow keys go along the row, and the down arrow into the panel.',
      },
    },
  },
  args: { 'aria-label': 'Main' },
} satisfies Meta<typeof NavigationMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

// ---------------------------------------------------------------------------

const FlyoutContent = ({ links }: { links: string[] }) => (
  <div style={{ padding: 'var(--sv-space-3)', display: 'flex', flexDirection: 'column', gap: 4 }}>
    {links.map((link) => (
      <a
        key={link}
        href={`/${link.toLowerCase().replace(/\s+/g, '-')}`}
        style={{
          fontSize: 14,
          color: 'var(--sv-color-text-primary)',
          textDecoration: 'none',
          padding: 'var(--sv-space-1) var(--sv-space-2)',
        }}
      >
        {link}
      </a>
    ))}
  </div>
);

export const Default: Story = {
  args: {
    items: [
      { label: 'Home', href: '/home' },
      {
        label: 'Products',
        content: <FlyoutContent links={['Tasks', 'Ledger', 'Shopper', 'Wallet']} />,
      },
      {
        label: 'Company',
        content: <FlyoutContent links={['About', 'Blog', 'Careers']} />,
      },
      { label: 'Docs', href: '/docs' },
    ],
  },
};
