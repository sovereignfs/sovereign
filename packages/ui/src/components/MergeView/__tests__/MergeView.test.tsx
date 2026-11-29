// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MergeView, type MergeResult } from '../MergeView';

afterEach(cleanup);

const base = '1\n2\n3\n4\n5\n';
const ours = 'a\n2\n3\n4\nb\n';
const theirs = 'c\n2\n3\n4\nd\n';

const conflict = (number: number) =>
  within(screen.getByRole('group', { name: `Conflict ${number} of 2` }));
const status = () => screen.getByRole('status').textContent;
const last = (seen: ReturnType<typeof vi.fn>) => seen.mock.lastCall?.[0] as MergeResult;

describe('MergeView', () => {
  it('shows each conflict with both sides and the text before, and chooses nothing', () => {
    const seen = vi.fn();
    render(<MergeView base={base} ours={ours} theirs={theirs} onResult={seen} />);
    expect(status()).toBe('2 of 2 conflicts to resolve.');
    const first = conflict(1);
    expect(first.getByText('yours').nextElementSibling?.textContent).toBe('a');
    expect(first.getByText('theirs').nextElementSibling?.textContent).toBe('c');
    expect(first.getByText('before both changes').parentElement?.textContent).toContain('1');
    for (const radio of screen.getAllByRole<HTMLInputElement>('radio')) {
      expect(radio.checked).toBe(false);
    }
    expect(last(seen)).toEqual({ text: null, open: 2, choices: [] });
  });

  it('gives the text once every conflict has a choice', () => {
    const seen = vi.fn();
    render(<MergeView base={base} ours={ours} theirs={theirs} onResult={seen} />);
    fireEvent.click(conflict(1).getByRole('radio', { name: 'Keep yours' }));
    expect(status()).toBe('1 of 2 conflicts to resolve.');
    expect(last(seen).text).toBeNull();
    fireEvent.click(conflict(2).getByRole('radio', { name: 'Keep theirs' }));
    expect(status()).toBe('All conflicts are resolved.');
    expect(last(seen)).toEqual({ text: 'a\n2\n3\n4\nd\n', open: 0, choices: ['ours', 'theirs'] });
    fireEvent.click(conflict(2).getByRole('radio', { name: 'Keep both' }));
    expect(last(seen).text).toBe('a\n2\n3\n4\nb\nd\n');
  });

  it('lets a text be written, starting from the choice made, with the sides’ line breaks', () => {
    const seen = vi.fn();
    render(<MergeView base={'1\r\n'} ours={'a\r\n'} theirs={'c\r\n'} onResult={seen} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Keep theirs' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Write it' }));
    const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Text for conflict 1' });
    expect(field.value).toBe('c\n');
    expect(last(seen).text).toBe('c\r\n');
    fireEvent.change(field, { target: { value: 'both of us\nagree\n' } });
    expect(last(seen).text).toBe('both of us\r\nagree\r\n');
  });

  it('starts a written text from the person’s side, or from both', () => {
    render(<MergeView base="1" ours="a" theirs="c" />);
    fireEvent.click(screen.getByRole('radio', { name: 'Write it' }));
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('a');
    fireEvent.click(screen.getByRole('radio', { name: 'Keep both' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Write it' }));
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('a\nc');
  });

  it('marks the changes it applied, with their side', () => {
    const seen = vi.fn();
    render(
      <MergeView
        base={base}
        ours={base.replace('1', 'one')}
        theirs={base.replace('5', 'five')}
        labels={{ ours: 'your draft', theirs: 'the branch' }}
        onResult={seen}
      />,
    );
    expect(status()).toBe('No conflicts: both changes are put together.');
    expect(screen.getByRole('group', { name: 'Changed in your draft' }).textContent).toContain(
      'one',
    );
    expect(screen.getByRole('group', { name: 'Changed in the branch' }).textContent).toContain(
      'five',
    );
    expect(last(seen).text).toBe('one\n2\n3\n4\nfive\n');
  });

  it('says what was removed, and what was made alike', () => {
    render(<MergeView base={'x\ny\nz\n'} ours={'x\nz\n'} theirs={'x\nz\n'} />);
    expect(screen.getByRole('group', { name: 'Changed alike in both' }).textContent).toContain(
      'Lines removed.',
    );
  });

  it('takes choices already made', () => {
    const seen = vi.fn();
    render(
      <MergeView
        base={base}
        ours={ours}
        theirs={theirs}
        defaultChoices={['theirs', 'ours']}
        onResult={seen}
      />,
    );
    expect(conflict(1).getByRole<HTMLInputElement>('radio', { name: 'Keep theirs' }).checked).toBe(
      true,
    );
    expect(last(seen).text).toBe('c\n2\n3\n4\nb\n');
  });

  it('forgets its choices when the texts change', () => {
    const seen = vi.fn();
    const { rerender } = render(<MergeView base="1" ours="a" theirs="c" onResult={seen} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Keep yours' }));
    rerender(<MergeView base="1" ours="a" theirs="new" onResult={seen} />);
    expect(status()).toBe('1 of 1 conflict to resolve.');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Keep yours' }).checked).toBe(false);
    expect(last(seen)).toEqual({ text: null, open: 1, choices: [] });
  });

  it('tells the app once for each change, whatever function it is given', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<MergeView base="1" ours="a" theirs="c" onResult={first} />);
    rerender(<MergeView base="1" ours="a" theirs="c" onResult={second} />);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: 'Keep yours' }));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps each conflict’s radios to themselves', () => {
    render(<MergeView base={base} ours={ours} theirs={theirs} />);
    const names = screen.getAllByRole<HTMLInputElement>('radio').map((radio) => radio.name);
    expect(new Set(names).size).toBe(2);
  });

  it('folds away unchanged lines until they are asked for', () => {
    const long = Array.from({ length: 20 }, (_, i) => `line ${i}\n`).join('');
    render(<MergeView base={`x\n${long}y\n`} ours={`a\n${long}y\n`} theirs={`x\n${long}b\n`} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show 14 unchanged lines' }));
    expect(screen.queryByRole('button', { name: /unchanged/ })).toBeNull();
  });
});
