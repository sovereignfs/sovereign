// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Badge } from '../Badge';

afterEach(cleanup);

describe('Badge', () => {
  it('renders its children', () => {
    render(<Badge>Owner</Badge>);
    expect(screen.getByText('Owner')).toBeDefined();
  });

  it('defaults to role variant', () => {
    render(<Badge>Admin</Badge>);
    expect(screen.getByText('Admin').closest('span')?.dataset.variant).toBe('role');
  });

  it('applies mono variant class', () => {
    render(<Badge variant="mono">platform</Badge>);
    expect(screen.getByText('platform').closest('span')?.dataset.variant).toBe('mono');
  });

  it('renders status variant with a dot element', () => {
    const { container } = render(
      <Badge variant="status" status="active">
        Active
      </Badge>,
    );
    const dots = container.querySelectorAll('[aria-hidden]');
    expect(dots.length).toBe(1);
    expect(dots.item(0).className).toContain('ui:bg-success');
  });

  it('uses red dot for deactivated status', () => {
    const { container } = render(
      <Badge variant="status" status="deactivated">
        Deactivated
      </Badge>,
    );
    expect(container.querySelector('[aria-hidden]')?.className).toContain('ui:bg-destructive');
  });

  it('uses amber dot for invited status', () => {
    const { container } = render(
      <Badge variant="status" status="invited">
        Invited
      </Badge>,
    );
    expect(container.querySelector('[aria-hidden]')?.className).toContain('ui:bg-warning');
  });

  it('uses grey dot for neutral status', () => {
    const { container } = render(
      <Badge variant="status" status="neutral">
        Neutral
      </Badge>,
    );
    expect(container.querySelector('[aria-hidden]')?.className).toContain('ui:bg-muted-foreground');
  });

  it('does not render a dot for role variant', () => {
    const { container } = render(<Badge variant="role">Owner</Badge>);
    expect(container.querySelectorAll('[aria-hidden]').length).toBe(0);
  });

  it('defaults to md size', () => {
    render(<Badge>Admin</Badge>);
    expect(screen.getByText('Admin').closest('span')?.dataset.size).toBe('md');
  });

  it('applies xs, sm, and lg size classes', () => {
    const { rerender } = render(<Badge size="xs">Admin</Badge>);
    expect(screen.getByText('Admin').closest('span')?.dataset.size).toBe('xs');
    rerender(<Badge size="sm">Admin</Badge>);
    expect(screen.getByText('Admin').closest('span')?.dataset.size).toBe('sm');
    rerender(<Badge size="lg">Admin</Badge>);
    expect(screen.getByText('Admin').closest('span')?.dataset.size).toBe('lg');
  });

  it('defaults to uppercase display', () => {
    render(<Badge>Owner</Badge>);
    expect(screen.getByText('Owner').closest('span')?.dataset.uppercase).toBe('true');
  });

  it('omits the uppercase class when uppercase is false', () => {
    render(<Badge uppercase={false}>Owner</Badge>);
    expect(screen.getByText('Owner').closest('span')?.dataset.uppercase).toBeUndefined();
  });
});
