import type { Meta, StoryObj } from '@storybook/react-vite';
import { NavTabs } from '../components/NavTabs/NavTabs';

const items = [
  { label: 'Overview', href: '#overview', active: true },
  { label: 'Users', href: '#users' },
  { label: 'Plugins', href: '#plugins' },
  { label: 'Settings', href: '#settings' },
];

const meta = {
  title: 'Components/NavTabs',
  component: NavTabs,
  parameters: { layout: 'padded' },
  args: { items },
} satisfies Meta<typeof NavTabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** On a phone the row scrolls, and starts with the current tab in view. */
export const ManyTabs: Story = {
  args: {
    items: [
      { label: 'Profile', href: '#profile' },
      { label: 'Security', href: '#security' },
      { label: 'Notifications', href: '#notifications' },
      { label: 'Preferences', href: '#preferences' },
      { label: 'Data & Privacy', href: '#data' },
      { label: 'Sessions', href: '#sessions', active: true },
    ],
  },
  parameters: { viewport: { defaultViewport: 'mobile' } },
};

/** Simulates a consumer swapping in a client-side router link (e.g. Next's
 * `<Link replace>` inside an overlay-shell plugin) instead of a plain `<a>`. */
export const WithCustomLinkRenderer: Story = {
  args: {
    renderLink: (item, linkProps) => (
      <button
        type="button"
        className={linkProps.className}
        aria-current={linkProps['aria-current']}
        onClick={() => console.log(`client-side navigate to ${item.href}`)}
      >
        {linkProps.children}
      </button>
    ),
  },
};
