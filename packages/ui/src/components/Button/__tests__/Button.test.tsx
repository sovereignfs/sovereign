// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from '../Button';

describe('Button', () => {
  it('renders its children', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole('button', { name: 'Click me' })).toBeDefined();
  });

  it('says its variant and size', () => {
    render(
      <Button variant="ghost" size="sm">
        Go
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Go' });
    expect(button.dataset.variant).toBe('ghost');
    expect(button.dataset.size).toBe('sm');
  });

  it('takes the lg size', () => {
    render(<Button size="lg">Upgrade</Button>);
    expect(screen.getByRole('button', { name: 'Upgrade' }).dataset.size).toBe('lg');
  });

  it('is md by default', () => {
    render(<Button>Confirm</Button>);
    expect(screen.getByRole('button', { name: 'Confirm' }).dataset.size).toBe('md');
  });

  it('defaults to type="button"', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('type')).toBe('button');
  });

  it('forwards native button props', () => {
    render(<Button disabled>Nope</Button>);
    expect((screen.getByRole('button', { name: 'Nope' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('takes the destructive variant', () => {
    render(<Button variant="destructive">Delete</Button>);
    expect(screen.getByRole('button', { name: 'Delete' }).dataset.variant).toBe('destructive');
  });

  it('disables the button and sets aria-busy when loading', () => {
    render(<Button loading>Submit</Button>);
    const button = screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  });

  it('does not set aria-busy when not loading', () => {
    render(<Button>Continue</Button>);
    expect(screen.getByRole('button', { name: 'Continue' }).getAttribute('aria-busy')).toBeNull();
  });

  it('respects an explicit disabled prop independent of loading', () => {
    render(<Button disabled>Archive</Button>);
    const button = screen.getByRole('button', { name: 'Archive' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBeNull();
  });

  it('is a square when it is one icon', () => {
    render(
      <Button iconOnly aria-label="Search">
        <svg />
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Search' }).className).toContain('ui:aspect-square');
  });
});
