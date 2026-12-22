// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Section } from '../Section';

afterEach(cleanup);

/** Classes are unhashed under Vitest, so they are compared whole: `gapMd` is not `md`. */
const classes = (element: Element) => element.className.split(/\s+/).filter(Boolean);

describe('Section', () => {
  it('is named by its heading', () => {
    render(<Section title="Devices">Two</Section>);
    expect(screen.getByRole('region', { name: 'Devices' }).textContent).toBe('DevicesTwo');
    expect(screen.getByRole('heading', { level: 2, name: 'Devices' })).toBeDefined();
  });

  it('gives two sections with the same title names of their own', () => {
    render(
      <>
        <Section title="Devices" />
        <Section title="Devices" />
      </>,
    );
    const ids = screen
      .getAllByRole('region')
      .map((section) => section.getAttribute('aria-labelledby'));
    expect(new Set(ids).size).toBe(2);
  });

  it('shows a description and an action, a line when divided, and another heading level', () => {
    render(
      <Section
        title="Devices"
        description="That can sign in."
        action={<button type="button">Remove all</button>}
        headingLevel={3}
        divided
      />,
    );
    expect(screen.getByText('That can sign in.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Remove all' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 3 })).toBeDefined();
    expect(classes(screen.getByRole('region'))).toContain('divided');
  });
});
