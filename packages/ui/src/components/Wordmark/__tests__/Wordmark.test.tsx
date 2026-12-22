// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Wordmark } from '../Wordmark';

afterEach(cleanup);

describe('Wordmark', () => {
  it('is a link home named by the app, with the name drawn in lower case and a dot', () => {
    render(<Wordmark name="Shopper" />);
    const link = screen.getByRole('link', { name: 'Shopper' });
    expect(link.getAttribute('href')).toBe('/');
    expect(link.textContent).toBe('shopper.');
  });

  it('draws the letters it is given', () => {
    render(<Wordmark name="Fjord Web" mark="fjord." />);
    expect(screen.getByRole('link', { name: 'Fjord Web' }).textContent).toBe('fjord.');
  });

  it("uses the app's own link element, with everything it needs", () => {
    render(
      <Wordmark
        name="Tally"
        href="/home"
        renderLink={({ children, ...props }) => (
          <a {...props} data-router="yes">
            {children}
          </a>
        )}
      />,
    );
    const link = screen.getByRole('link', { name: 'Tally' });
    expect(link.dataset.router).toBe('yes');
    expect(link.getAttribute('href')).toBe('/home');
    expect(link.className).toBe('brand');
  });
});
