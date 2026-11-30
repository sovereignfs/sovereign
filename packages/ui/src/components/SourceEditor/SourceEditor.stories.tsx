import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FormField } from '../FormField/FormField';
import { SourceEditor } from './SourceEditor';

const markdown = `---
title: Launch notes
tags: [planning, launch]
---

# Launch notes

Draft the **announcement** and check the [links](https://example.org "Links") before publishing.
A long line wraps where the field ends, and the colours wrap with it, so that what a person reads and what they type stay together.

- [x] Write it
- [ ] Read it again

> Quoted, with \`code\` and an image ![A chart](./chart.png).

\`\`\`ts
const published = false; // not yet
\`\`\`

| Day     | Task    |
| ------- | ------- |
| Monday  | Draft   |
`;

const mdx = `import { Callout } from '../components/Callout.astro';
export const year = 2026;

# Components in the text

<Callout type="note" title="Written as text">
  The total for {year} is {total.toFixed(2)}.
</Callout>

{/* A comment that is not shown. */}
`;

const meta = {
  title: 'Components/SourceEditor',
  component: SourceEditor,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Plain text with Markdown or MDX colours: a textarea over a coloured copy, so editing is the browser’s own. Every line keeps its own line break. Tab leaves the field; Ctrl or Cmd with ] and [ indents and outdents; Enter goes on with a list or a quote.',
      },
    },
  },
  args: { defaultValue: markdown, 'aria-label': 'Body' },
} satisfies Meta<typeof SourceEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Mdx: Story = {
  args: { defaultValue: mdx, language: 'mdx', lineNumbers: true },
};

export const InAForm: Story = {
  render: () => (
    <FormField
      label="Raw frontmatter"
      hint="Saved exactly as typed."
      error="Line 2: expected a value."
    >
      {(field) => <SourceEditor {...field} invalid rows={4} defaultValue={'---\ntitle:\n---\n'} />}
    </FormField>
  ),
};

export const ReadOnly: Story = {
  args: { readOnly: true, rows: 6 },
};

export const Controlled: Story = {
  render: function Render() {
    const [value, setValue] = useState('- one\r\n- two\r\n');
    return (
      <div style={{ display: 'grid', gap: 'var(--sv-space-3)' }}>
        <SourceEditor aria-label="List" rows={4} value={value} onChange={setValue} />
        <pre aria-label="What the app is given" style={{ whiteSpace: 'pre-wrap' }}>
          {JSON.stringify(value)}
        </pre>
      </div>
    );
  },
};

export const LongText: Story = {
  args: { defaultValue: markdown.repeat(20), highlightLimit: 2000 },
};
