import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MarkdownEditor, type MarkdownEditorProps } from './MarkdownEditor';

const writing = `## Opening hours

We are open from **nine** to _five_, and by [appointment](https://example.org "Write to us").

- Monday to Friday
- Saturday mornings
    - from October only

1. Ring the bell
2. Show your card

- [x] Print the signs
- [ ] Order the badges

> Bring a coat: the reading room is cool.

| Day      | Opens | Closes |
| :------- | ----: | -----: |
| Weekdays |  9:00 |  17:00 |
| Saturday | 10:00 |  13:00 |

\`\`\`json
{ "closed": ["Sunday"] }
\`\`\`

---

![The reading room](./images/room.png)
`;

const refused = `# A page with markup

Some <mark>marked</mark> words and a footnote.[^1]

<div class="note">
  A note in HTML.
</div>

[^1]: What the footnote says.
`;

// A picture drawn here, so that the story asks nothing of any network.
const room = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#a1a1aa"/><circle cx="80" cy="60" r="30" fill="#fafafa"/></svg>',
)}`;

/** An app that keeps the text, and shows what it is given. */
function Kept({ value: first, ...rest }: MarkdownEditorProps) {
  const [value, setValue] = useState(first ?? '');
  return (
    <div style={{ display: 'grid', gap: 'var(--sv-space-3)' }}>
      <MarkdownEditor {...rest} value={value} onChange={setValue} />
      <details>
        <summary>What the app is given</summary>
        <pre aria-label="The text" style={{ whiteSpace: 'pre-wrap' }}>
          {value}
        </pre>
      </details>
    </div>
  );
}

const meta = {
  title: 'Components/MarkdownEditor',
  component: MarkdownEditor,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A rich view and a Markdown view of one text. A text the rich view cannot hold byte for byte is shown there read only, with the reason. From @sovereignfs/ui/markdown-editor; its packages are optional peers.',
      },
    },
  },
  args: {
    'aria-label': 'Body',
    value: writing,
    imageSrc: (source: string) => (source === './images/room.png' ? room : null),
  },
  render: (args) => <Kept {...args} />,
} satisfies Meta<typeof MarkdownEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ReadOnlyWithAReason: Story = { args: { value: refused } };

export const MarkdownView: Story = { args: { defaultView: 'markdown' } };

export const Empty: Story = { args: { value: '' } };

export const OnlyRead: Story = { args: { readOnly: true } };

export const WithoutImagePreviews: Story = { args: { imageSrc: undefined } };
