// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { Tabs } from '../Tabs';

afterEach(cleanup);

const items = [
  { label: 'Overview', value: 'overview' },
  { label: 'Users', value: 'users' },
  { label: 'Plugins', value: 'plugins' },
];

describe('Tabs', () => {
  it('renders all items as tab buttons', () => {
    render(<Tabs items={items} value="overview" onChange={() => {}} aria-label="Console" />);
    expect(screen.getAllByRole('tab').length).toBe(3);
  });

  it('marks the active tab as selected', () => {
    render(<Tabs items={items} value="users" onChange={() => {}} aria-label="Console" />);
    expect(screen.getByRole('tab', { name: 'Users' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'false',
    );
  });

  it('is one stop for Tab, at the chosen tab, or at the first when none is', () => {
    const stops = () => screen.getAllByRole('tab').map((tab) => tab.tabIndex);
    const { rerender } = render(
      <Tabs items={items} value="plugins" onChange={() => {}} aria-label="Console" />,
    );
    expect(stops()).toEqual([-1, -1, 0]);
    rerender(<Tabs items={items} value="none" onChange={() => {}} aria-label="Console" />);
    expect(stops()).toEqual([0, -1, -1]);
  });

  it('moves with the arrow keys, Home and End, and chooses nothing by it', () => {
    const onChange = vi.fn();
    render(<Tabs items={items} value="overview" onChange={onChange} aria-label="Console" />);
    const on = () => document.activeElement?.textContent;
    const press = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key });
    screen.getByRole('tab', { name: 'Overview' }).focus();
    press('ArrowRight');
    expect(on()).toBe('Users');
    press('End');
    expect(on()).toBe('Plugins');
    press('ArrowRight');
    expect(on()).toBe('Overview');
    press('ArrowLeft');
    expect(on()).toBe('Plugins');
    press('Home');
    expect(on()).toBe('Overview');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves a key pressed with a modifier to the browser', () => {
    render(<Tabs items={items} value="overview" onChange={() => {}} aria-label="Console" />);
    const first = screen.getByRole('tab', { name: 'Overview' });
    first.focus();
    expect(fireEvent.keyDown(first, { key: 'ArrowRight', metaKey: true })).toBe(true);
    expect(document.activeElement).toBe(first);
  });

  it('calls onChange with the clicked tab value', () => {
    const onChange = vi.fn();
    render(<Tabs items={items} value="overview" onChange={onChange} aria-label="Console" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Users' }));
    expect(onChange).toHaveBeenCalledWith('users');
  });

  it('exposes a tablist with the given aria-label', () => {
    render(<Tabs items={items} value="overview" onChange={() => {}} aria-label="Nav" />);
    expect(screen.getByRole('tablist', { name: 'Nav' })).toBeDefined();
  });
});
