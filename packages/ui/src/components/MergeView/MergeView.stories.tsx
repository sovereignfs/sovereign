import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MergeView, type MergeResult } from './MergeView';

const base = `# Opening hours

We are open from nine to five.

## Where to find us

The old library, second floor.
Ring the bell twice.

Bring your card.
`;

const ours = base
  .replace('nine to five', 'nine to six')
  .replace('Bring your card.', 'Bring your library card.');

const theirs = base.replace('nine to five', 'ten to five').replace('second floor', 'first floor');

const meta = {
  title: 'Components/MergeView',
  component: MergeView,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A three-way merge of text for a person to resolve. Changes one side made are applied and marked; each conflict waits for a choice, and the app is given the text once none is open.',
      },
    },
  },
  args: { base, ours, theirs },
} satisfies Meta<typeof MergeView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Resolved: Story = {
  args: { defaultChoices: [{ text: 'We are open from nine to six.\n' }] },
};

export const NoConflicts: Story = {
  args: { theirs: base.replace('second floor', 'first floor') },
};

export const WhatTheAppIsGiven: Story = {
  render: function Render(args) {
    const [result, setResult] = useState<MergeResult>();
    return (
      <div style={{ display: 'grid', gap: 'var(--sv-space-4)' }}>
        <MergeView
          {...args}
          onResult={setResult}
          labels={{ ours: 'your draft', theirs: 'the branch' }}
        />
        <pre aria-label="Merged text" style={{ whiteSpace: 'pre-wrap' }}>
          {result?.text ?? `${result?.open ?? 0} open`}
        </pre>
      </div>
    );
  },
};
