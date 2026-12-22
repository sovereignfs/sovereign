// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { List, ListRow } from '../ListRow';

afterEach(cleanup);

/** Classes are unhashed under Vitest, so they are compared whole: `gapMd` is not `md`. */
const classes = (element: Element) => element.className.split(/\s+/).filter(Boolean);

describe('ListRow', () => {
  it('is an item of a list, with its text, its picture and what can be done', () => {
    render(
      <List aria-label="Shortcuts">
        <ListRow
          leading={<img alt="" src="data:," />}
          title="Mail"
          description="https://mail.example.org"
          actions={<button type="button">Edit</button>}
        />
        <ListRow title="Files" />
      </List>,
    );
    expect(screen.getByRole('list', { name: 'Shortcuts' })).toBeDefined();
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Mailhttps://mail.example.orgEdit',
      'Files',
    ]);
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDefined();
  });

  it('leaves out what it is not given', () => {
    render(
      <List>
        <ListRow title="Files" />
      </List>,
    );
    expect(screen.getByRole('listitem').children).toHaveLength(1);
  });

  it('cuts the description to a line only when asked', () => {
    const { rerender } = render(<ListRow title="Mail" description="address" />);
    expect(classes(screen.getByText('address'))).toEqual(['description']);
    rerender(<ListRow title="Mail" description="address" truncate />);
    expect(classes(screen.getByText('address'))).toEqual(['description', 'truncate']);
  });
});
