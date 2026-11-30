import type { Meta, StoryObj } from '@storybook/react-vite';
import { CompareView } from './CompareView';

const lines = (words: string) =>
  words
    .split(' ')
    .map((word) => `- ${word}\n`)
    .join('');

const before = `---
title: Launch notes
---

# Launch notes

Draft the announcement and verify the links before publishing.

${lines('alder birch cedar elm fir hazel larch maple oak pine rowan spruce willow yew')}
## Later

Tell the mailing list.
`;

const after = `---
title: Launch notes for November
---

# Launch notes

Draft the announcement and check every link before publishing.
Ask a colleague to read it.

${lines('alder birch cedar elm fir hazel larch maple oak pine rowan spruce willow yew')}
## Later
`;

const meta = {
  title: 'Components/CompareView',
  component: CompareView,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Two texts side by side, the changed lines and words marked, and one under the other on a phone. Unchanged stretches are folded away until asked for.',
      },
    },
  },
  args: { before, after, beforeLabel: 'On the branch', afterLabel: 'Your draft' },
} satisfies Meta<typeof CompareView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Stacked: Story = { args: { layout: 'stacked' } };

export const EveryLine: Story = { args: { context: null } };

export const LineBreaksOnly: Story = {
  args: { before: 'one\ntwo\n', after: 'one\r\ntwo' },
};

export const Same: Story = { args: { before, after: before } };
