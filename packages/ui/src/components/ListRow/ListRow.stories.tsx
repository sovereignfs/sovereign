import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { List, ListRow } from './ListRow';

const meta = {
  title: 'Components/ListRow',
  component: ListRow,
  parameters: { layout: 'padded' },
  args: { title: 'Mail' },
} satisfies Meta<typeof ListRow>;

export default meta;
type Story = StoryObj<typeof meta>;

const edit = (
  <Button size="sm" variant="secondary">
    Edit
  </Button>
);

export const Default: Story = {
  render: () => (
    <List>
      <ListRow title="Mail" description="https://mail.example.org" actions={edit} />
      <ListRow title="Files" description="https://files.example.org" actions={edit} />
    </List>
  ),
};

export const WithPicturesAndLongText: Story = {
  render: () => (
    <List>
      <ListRow
        leading={<Icon name="link" aria-hidden />}
        title="A page with a long address"
        description="https://example.org/a/very/long/address/that/does/not/fit/on/one/line/of/a/phone/or/even/a/laptop"
        truncate
        actions={edit}
      />
      <ListRow
        leading={<Icon name="link" aria-hidden />}
        title="The same, wrapped"
        description="https://example.org/a/very/long/address/that/does/not/fit/on/one/line/of/a/phone/or/even/a/laptop"
        actions={edit}
      />
    </List>
  ),
};

/** The actions go under the text when there is too little room beside it. */
export const Narrow: Story = {
  render: () => (
    <div style={{ width: 280 }}>
      <List>
        <ListRow
          title="Anna’s phone"
          description="Added yesterday"
          actions={
            <>
              {edit}
              <Button size="sm" variant="destructive">
                Remove
              </Button>
            </>
          }
        />
      </List>
    </div>
  ),
};
