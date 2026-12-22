// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MobileFooter } from '../MobileFooter';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const oneIcon = [{ icon: <span>icon</span>, label: 'Home' }];
const twoIcons = [
  { icon: <span>icon</span>, label: 'Home' },
  { icon: <span>icon</span>, label: 'Calendar' },
];
const leftTwo = [
  { icon: <span>icon</span>, label: 'Home' },
  { icon: <span>icon</span>, label: 'Calendar' },
];
const rightTwo = [
  { icon: <span>icon</span>, label: 'Search' },
  { icon: <span>icon</span>, label: 'Activity' },
];

describe('MobileFooter self-measured height', () => {
  afterEach(() => {
    document.getElementById('sv-app-shell')?.remove();
  });

  it('publishes its rendered height as --sv-shell-footer-height on #sv-app-shell', () => {
    const shell = document.createElement('div');
    shell.id = 'sv-app-shell';
    document.body.appendChild(shell);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 64,
      width: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      x: 0,
      y: 0,
      toJSON() {},
    } as DOMRect);

    render(<MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={oneIcon} />);

    expect(shell.style.getPropertyValue('--sv-shell-footer-height')).toBe('64px');
  });

  it('removes the override on unmount', () => {
    const shell = document.createElement('div');
    shell.id = 'sv-app-shell';
    document.body.appendChild(shell);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 64,
      width: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      x: 0,
      y: 0,
      toJSON() {},
    } as DOMRect);

    const { unmount } = render(
      <MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={oneIcon} />,
    );
    expect(shell.style.getPropertyValue('--sv-shell-footer-height')).toBe('64px');

    unmount();
    expect(shell.style.getPropertyValue('--sv-shell-footer-height')).toBe('');
  });

  it('never throws when #sv-app-shell is absent (Storybook, unit tests, other hosts)', () => {
    expect(() =>
      render(<MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={oneIcon} />),
    ).not.toThrow();
  });
});

describe('MobileFooter', () => {
  it('always renders the centered launcher button', () => {
    render(<MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={oneIcon} />);

    expect(screen.getByRole('button', { name: 'Apps' })).toBeDefined();
  });

  it('calls onOpenApps when the launcher is pressed', () => {
    const onOpenApps = vi.fn();
    render(<MobileFooter onOpenApps={onOpenApps} leftIcons={oneIcon} rightIcons={oneIcon} />);

    fireEvent.click(screen.getByRole('button', { name: 'Apps' }));
    expect(onOpenApps).toHaveBeenCalledTimes(1);
  });

  it('names the centered button as the app says, keeping what it opens', () => {
    const onOpenApps = vi.fn();
    render(
      <MobileFooter
        onOpenApps={onOpenApps}
        launcherLabel="Lists"
        launcherIcon={<span data-testid="lists-icon" />}
        leftIcons={oneIcon}
        rightIcons={oneIcon}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Apps' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lists' }));
    expect(onOpenApps).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('lists-icon')).toBeDefined();
  });

  it('renders 1+1 and 2+2 icon layouts', () => {
    const { rerender } = render(
      <MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={oneIcon} />,
    );
    expect(screen.getAllByRole('button').length).toBe(3);

    rerender(<MobileFooter onOpenApps={() => {}} leftIcons={leftTwo} rightIcons={rightTwo} />);
    expect(screen.getByLabelText('Calendar')).toBeDefined();
    expect(screen.getByLabelText('Activity')).toBeDefined();
  });

  it('logs a dev-mode console.error when left/right icon counts mismatch, but never throws', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(<MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={twoIcons} />),
    ).not.toThrow();

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('leftIcons'));
  });

  it('does not call console.error in production even with mismatched counts', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<MobileFooter onOpenApps={() => {}} leftIcons={oneIcon} rightIcons={twoIcons} />);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("makes its links with the app's own element, and leaves its buttons alone", () => {
    const home = { icon: <span>icon</span>, label: 'Home', href: '/', active: true };
    render(
      <MobileFooter
        onOpenApps={() => {}}
        leftIcons={[home]}
        rightIcons={[{ icon: <span>icon</span>, label: 'Search', onClick: () => {} }]}
        renderLink={(item, { children, ...props }) => (
          <a {...props} data-router={item.label}>
            {children}
          </a>
        )}
      />,
    );
    const link = screen.getByRole('link', { name: 'Home' });
    expect(link.dataset.router).toBe('Home');
    expect(link.getAttribute('href')).toBe('/');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(link.className).toContain('navItem');
    expect(link.textContent).toBe('icon');
    expect(screen.getByRole('button', { name: 'Search' })).toBeDefined();
  });
});
