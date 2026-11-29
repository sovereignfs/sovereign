// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CompareView } from '../CompareView';

afterEach(cleanup);

const rows = () => screen.getAllByRole('row');
const numbered = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `line ${from + i}\n`).join('');

describe('CompareView', () => {
  it('is a table of the two texts, named after them', () => {
    render(<CompareView before="a" after="b" beforeLabel="Branch" afterLabel="Draft" />);
    const table = screen.getByRole('table', { name: 'Branch and Draft' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['−Branch', '+Draft']);
  });

  it('marks what was removed and added, in words a screen reader hears', () => {
    const { container } = render(<CompareView before={'same\nold\n'} after={'same\nnew\n'} />);
    const removed = container.querySelector('[data-change="removed"]');
    const added = container.querySelector('[data-change="added"]');
    expect(removed?.textContent).toBe('2−Removed, line 2: old');
    expect(added?.textContent).toBe('2+Added, line 2: new');
    expect(rows()).toHaveLength(3);
  });

  it('marks the words that differ in lines that read alike', () => {
    const { container } = render(
      <CompareView before="the old cat sat here" after="the new cat sat here" />,
    );
    expect(container.querySelector('del')?.textContent).toBe('old');
    expect(container.querySelector('ins')?.textContent).toBe('new');
  });

  it('marks no words in lines with little in common', () => {
    const { container } = render(<CompareView before="alpha beta gamma" after="x y z" />);
    expect(container.querySelector('del, ins')).toBeNull();
  });

  it('says how line breaks differ where the lines read alike', () => {
    render(<CompareView before={'a\n'} after={'a\r\n'} />);
    expect(screen.getByText('LF')).toBeTruthy();
    expect(screen.getByText('CRLF')).toBeTruthy();
    cleanup();
    render(<CompareView before={'a\n'} after="a" />);
    expect(screen.getByText('no line break')).toBeTruthy();
  });

  it('keeps an empty cell beside a line only one text has', () => {
    const { container } = render(<CompareView before={'a\n'} after={'a\nb\n'} />);
    const row = rows()[2] as HTMLElement;
    expect(within(row).getAllByRole('cell')).toHaveLength(2);
    expect(row.querySelector('[data-side="before"]')?.textContent).toBe('');
    expect(container.querySelectorAll('[data-change="added"]')).toHaveLength(1);
  });

  it('folds away unchanged lines until they are asked for', () => {
    const before = `${numbered(1, 20)}end old\n`;
    const after = `${numbered(1, 20)}end new\n`;
    const { container } = render(<CompareView before={before} after={after} />);
    const shown = () =>
      [...container.querySelectorAll('[data-side="after"] .text')].map((text) => text.textContent);
    expect(shown()).toEqual(['line 18', 'line 19', 'line 20', 'end new']);
    // The three lines before the change stay; at the start of the text there are none to keep.
    expect(rows()).toHaveLength(1 + 1 + 3 + 1);
    fireEvent.click(screen.getByRole('button', { name: 'Show 17 unchanged lines' }));
    expect(rows()).toHaveLength(1 + 20 + 1);
    expect(shown()).toHaveLength(21);
  });

  it('keeps lines on both sides of a fold between two changes, and shows all when asked', () => {
    const before = `a\n${numbered(1, 10)}z\n`;
    const after = `A\n${numbered(1, 10)}Z\n`;
    const { rerender } = render(<CompareView before={before} after={after} context={2} />);
    expect(screen.getByRole('button', { name: 'Show 6 unchanged lines' })).toBeTruthy();
    rerender(<CompareView before={before} after={after} context={null} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(rows()).toHaveLength(1 + 12);
  });

  it('says when the two are the same, and shows the text', () => {
    render(<CompareView before={numbered(1, 12)} after={numbered(1, 12)} />);
    expect(screen.getByText('The two texts are the same.')).toBeTruthy();
    expect(rows()).toHaveLength(13);
  });

  it('can be stacked at any width, and takes the caller’s class', () => {
    const { container } = render(
      <CompareView before="a" after="b" layout="stacked" className="mine" />,
    );
    const root = container.firstChild as HTMLElement;
    expect(root.className).toContain('stacked');
    expect(root.className).toContain('mine');
    expect(container.querySelector('[style]')).toBeNull();
  });
});
