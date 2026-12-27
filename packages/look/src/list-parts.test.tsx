// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Level, Marks } from './marks.js';
import { Places, type PlaceLink } from './places.js';
import { Tick, TickRow } from './tick.js';

afterEach(cleanup);

describe('the marks', () => {
  const marks = (label = '2 of 5') => screen.getByRole('img', { name: label });
  const drawn = () =>
    [...marks().children].map((group) =>
      [...group.children].map((mark) => (mark.hasAttribute('data-done') ? 1 : 0)),
    );

  it('are one for each thing, by aisle, with what is done solid', () => {
    render(
      <Marks
        label="2 of 5"
        groups={[
          { key: 'fruit', of: 2, done: 0 },
          { key: 'bread', of: 3, done: 2 },
        ]}
      />,
    );
    expect(drawn()).toEqual([
      [0, 0],
      [1, 1, 0],
    ]);
  });

  it('have no gap for an aisle with nothing, and never more solid ones than things', () => {
    render(
      <Marks
        label="2 of 5"
        groups={[
          { key: 'none', of: 0, done: 0 },
          { key: 'wrong', of: -3, done: 1 },
          { key: 'over', of: 2, done: 9 },
        ]}
      />,
    );
    expect(drawn()).toEqual([[1, 1]]);
  });

  it('stand closer when there are many, counted over every aisle', () => {
    const groups = (of: number) => [
      { key: 'a', of: 20, done: 0 },
      { key: 'b', of, done: 0 },
    ];
    const { rerender } = render(<Marks label="2 of 5" groups={groups(20)} />);
    expect(marks().hasAttribute('data-many')).toBe(false);
    rerender(<Marks label="2 of 5" groups={groups(21)} />);
    expect(marks().hasAttribute('data-many')).toBe(true);
  });
});

describe('the level', () => {
  it.each(['plenty', 'some', 'low', 'out'] as const)('says %s in a word too', (level) => {
    const { container } = render(
      <button type="button">
        <Level level={level} word={`word for ${level}`} name="Coffee" about="lasts 3 weeks" />
      </button>,
    );
    const button = screen.getByRole('button');
    expect(button.textContent).toBe(`Coffee lasts 3 weeks word for ${level}`);
    expect(container.querySelector('[data-level]')?.getAttribute('data-level')).toBe(level);
    // Only what may stand in a button.
    expect(button.querySelector('div, p')).toBeNull();
  });

  it('has its word in the place of the name where there is none, once', () => {
    const { container } = render(<Level level="low" word="Low" about="goes on Groceries" />);
    expect(container.textContent).toBe('Low goes on Groceries');
    expect(container.querySelector('.k-level-name')?.textContent).toBe('Low');
  });
});

describe('a tick', () => {
  it('is a checkbox with the app’s words, and asks for the other state', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Tick label="Eggs" checked={false} onChange={onChange} />);
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Eggs' });
    fireEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith(true);
    // What is shown is what the app says, not what was pressed.
    expect(box.checked).toBe(false);
    rerender(<Tick label="Eggs" checked onChange={onChange} />);
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('is the whole row, which says its name, note and amount', () => {
    const onChange = vi.fn();
    render(<TickRow name="Feta" note="For Amara" amount="1" checked={false} onChange={onChange} />);
    screen.getByRole('checkbox', { name: 'Feta For Amara 1' });
    for (const text of ['Feta', 'For Amara', '1']) fireEvent.click(screen.getByText(text));
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('has no name that a form could send', () => {
    render(
      <form data-testid="form">
        <Tick label="Eggs" checked onChange={() => undefined} />
        <TickRow name="Feta" checked onChange={() => undefined} />
      </form>,
    );
    expect([...new FormData(screen.getByTestId<HTMLFormElement>('form'))]).toEqual([]);
  });
});

describe('the places', () => {
  const places: PlaceLink[] = [
    { name: 'To get', icon: 'to-get', href: '/' },
    { name: 'Shop', icon: 'shop', href: '/shop', current: true },
    { name: 'At home', icon: 'at-home', href: '/home' },
  ];

  it('are links in a part of the page with a name, and say where one is', () => {
    render(<Places label="Places" places={places} add={{ name: 'Add', href: '/add' }} />);
    const nav = screen.getByRole('navigation', { name: 'Places' });
    const links = [...nav.querySelectorAll('a')];
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['To get', '/'],
      ['Shop', '/shop'],
      ['At home', '/home'],
    ]);
    expect(links.map((a) => a.getAttribute('aria-current'))).toEqual([null, 'true', null]);
    // Adding is no place.
    const add = screen.getByRole('link', { name: 'Add' });
    expect(add.getAttribute('href')).toBe('/add');
    expect(nav.contains(add)).toBe(false);
  });

  it('add with a button where the app opens it on the page itself', () => {
    const onPress = vi.fn();
    render(<Places label="Places" places={places} add={{ name: 'Add', onPress }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('are made with the app’s own link, if it has one', () => {
    const Own = ({ href, children }: { href: string; children: ReactNode }) => (
      <a href={`/en${href}`}>{children}</a>
    );
    render(
      <Places label="Places" places={places} add={{ name: 'Add', href: '/add' }} link={Own} />,
    );
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/en/',
      '/en/shop',
      '/en/home',
      '/en/add',
    ]);
  });
});
