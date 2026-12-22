// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToggleButton } from '../ToggleButton';
import { ToggleButtonGroup } from '../ToggleButtonGroup';

const DAYS = [
  { value: 'mo', label: 'Mon' },
  { value: 'tu', label: 'Tue', disabled: true },
  { value: 'we', label: 'Wed' },
  { value: 'th', label: 'Thu' },
];

afterEach(cleanup);

describe('ToggleButton', () => {
  it('says whether it is on, and asks for the other when pressed', () => {
    const change = vi.fn();
    render(
      <ToggleButton pressed onPressedChange={change}>
        Starred
      </ToggleButton>,
    );
    const button = screen.getByRole('button', { name: 'Starred', pressed: true });
    fireEvent.click(button);
    expect(change).toHaveBeenCalledWith(false);
  });

  it('does not submit the form it is in', () => {
    render(<ToggleButton pressed={false} onPressedChange={() => {}} aria-label="Bold" iconOnly />);
    expect(screen.getByRole('button', { name: 'Bold' }).getAttribute('type')).toBe('button');
  });
});

describe('ToggleButtonGroup', () => {
  it('turns one on or off and leaves the others, in the order of the options', () => {
    const change = vi.fn();
    render(
      <ToggleButtonGroup value={['th', 'we']} onChange={change} options={DAYS} aria-label="Days" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mon' }));
    expect(change).toHaveBeenLastCalledWith(['mo', 'we', 'th']);
    fireEvent.click(screen.getByRole('button', { name: 'Wed' }));
    expect(change).toHaveBeenLastCalledWith(['th']);
  });

  it('is one stop for Tab, and the arrow keys pass over one that is not available', () => {
    render(<ToggleButtonGroup value={[]} onChange={() => {}} options={DAYS} aria-label="Days" />);
    const button = (name: string) => screen.getByRole('button', { name });
    const stops = () => screen.getAllByRole('button').filter((each) => each.tabIndex === 0);
    expect(stops()).toEqual([button('Mon')]);
    button('Mon').focus();
    fireEvent.keyDown(button('Mon'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(button('Wed'));
    expect(stops()).toEqual([button('Wed')]);
    fireEvent.keyDown(button('Wed'), { key: 'End' });
    expect(document.activeElement).toBe(button('Thu'));
  });

  it('names a button that shows only an icon', () => {
    render(
      <ToggleButtonGroup
        value={['b']}
        onChange={() => {}}
        options={[{ value: 'b', label: 'Bold', icon: <svg aria-hidden /> }]}
        aria-label="Text"
      />,
    );
    expect(screen.getByRole('button', { name: 'Bold', pressed: true })).toBeTruthy();
  });
});
