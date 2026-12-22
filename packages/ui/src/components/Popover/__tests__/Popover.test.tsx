// @vitest-environment jsdom
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { Popover } from '../Popover';

afterEach(cleanup);

const trigger = <button type="button">Open</button>;

describe('Popover', () => {
  it('renders the trigger element', () => {
    render(
      <Popover open={false} onClose={() => {}} aria-label="Menu" trigger={trigger}>
        Content
      </Popover>,
    );
    expect(screen.getByRole('button', { name: 'Open' })).toBeDefined();
  });

  it('does not render the panel when closed', () => {
    render(
      <Popover open={false} onClose={() => {}} aria-label="Menu" trigger={trigger}>
        Content
      </Popover>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders the panel with children when open', () => {
    render(
      <Popover open={true} onClose={() => {}} aria-label="Menu" trigger={trigger}>
        Panel content
      </Popover>,
    );
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeDefined();
    expect(screen.getByText('Panel content')).toBeDefined();
  });

  it('applies the right alignment class by default', () => {
    render(
      <Popover open={true} onClose={() => {}} aria-label="Menu" trigger={trigger}>
        Content
      </Popover>,
    );
    expect(screen.getByRole('dialog').dataset.align).toBe('end');
  });

  it('applies the left alignment class when specified', () => {
    render(
      <Popover open={true} onClose={() => {}} align="left" aria-label="Menu" trigger={trigger}>
        Content
      </Popover>,
    );
    expect(screen.getByRole('dialog').dataset.align).toBe('start');
  });

  it('calls onClose when Escape is pressed', () => {
    const onClose = vi.fn();
    render(
      <Popover open={true} onClose={onClose} aria-label="Menu" trigger={trigger}>
        Content
      </Popover>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('calls onClose when clicking outside the container', () => {
    const onClose = vi.fn();
    render(
      <Popover open={true} onClose={onClose} aria-label="Menu" trigger={trigger}>
        Content
      </Popover>,
    );
    fireEvent.click(document.body);
    expect(onClose).toHaveBeenCalledOnce();
  });

  describe('Escape precedence with a nested Popover', () => {
    it('defers Escape to a nested open Popover instead of closing the outer one', () => {
      const outerOnClose = vi.fn();

      function NestedHarness() {
        // Starts closed and opens via a later click, matching the real
        // sequence (e.g. a date-picker Popover opened from a field inside a
        // Combobox's own popover content) — mounting both already-open in
        // the same initial render would instead have React fire the child's
        // registration effect before the parent's in that one shared commit,
        // the one case this stack-order approach doesn't handle (see the
        // equivalent Dialog+ConfirmDialog regression test's own note).
        const [innerOpen, setInnerOpen] = useState(false);
        return (
          <Popover open={true} onClose={outerOnClose} aria-label="Outer" trigger={trigger}>
            <button type="button" onClick={() => setInnerOpen(true)}>
              Open inner
            </button>
            <Popover
              open={innerOpen}
              onClose={() => setInnerOpen(false)}
              aria-label="Inner"
              trigger={<span />}
            >
              Inner content
            </Popover>
          </Popover>
        );
      }

      render(<NestedHarness />);
      fireEvent.click(screen.getByRole('button', { name: 'Open inner' }));
      expect(screen.getByRole('dialog', { name: 'Inner' })).toBeTruthy();

      // The nested Popover is topmost — the outer Popover's own Escape
      // listener must not act while it's open.
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(outerOnClose).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog', { name: 'Inner' })).toBeNull();

      // With the inner one dismissed, the outer Popover is topmost again —
      // a second Escape now reaches it.
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(outerOnClose).toHaveBeenCalledOnce();
    });
  });

  it('does not call onClose when clicking inside the panel', () => {
    const onClose = vi.fn();
    render(
      <Popover open={true} onClose={onClose} aria-label="Menu" trigger={trigger}>
        <button type="button">Inside</button>
      </Popover>,
    );
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Inside' }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('applies the provided width as inline style', () => {
    render(
      <Popover open={true} onClose={() => {}} aria-label="Menu" width={320} trigger={trigger}>
        Content
      </Popover>,
    );
    expect((screen.getByRole('dialog') as HTMLElement).style.width).toBe('320px');
  });

  describe('align="auto"', () => {
    const rect = (partial: Partial<DOMRect>): DOMRect =>
      ({
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        toJSON() {},
        ...partial,
      }) as DOMRect;

    afterEach(() => {
      vi.restoreAllMocks();
    });

    /** A 44px trigger and a panel of `width`, in a viewport of `viewport`, with a scrolling ancestor from `scroller` when given. */
    function open({
      align = 'auto' as 'left' | 'right' | 'auto',
      viewport = 1280,
      at: [left, right] = [900, 944],
      width = 240,
      scroller,
      strict = false,
    }: {
      align?: 'left' | 'right' | 'auto';
      viewport?: number;
      at?: [number, number];
      width?: number;
      scroller?: [number, number];
      strict?: boolean;
    }) {
      Object.defineProperty(window, 'innerWidth', { value: viewport, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
      const containerRect = rect({ left, right, top: 12, bottom: 56, width: right - left });
      const panelRect = rect({ width, height: 136, top: 64, bottom: 200 });
      const scrollerRect = scroller
        ? rect({ left: scroller[0], right: scroller[1], top: 0, bottom: 800 })
        : containerRect;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        if (this.getAttribute('role') === 'dialog') return panelRect;
        return this.hasAttribute('data-scroller') ? scrollerRect : containerRect;
      });
      const popover = (
        <Popover
          open={true}
          onClose={() => {}}
          align={align}
          aria-label="Menu"
          width={width}
          trigger={trigger}
        >
          Content
        </Popover>
      );
      const inScroller = scroller ? (
        <div data-scroller style={{ overflowX: 'auto' }}>
          {popover}
        </div>
      ) : (
        popover
      );
      render(strict ? <StrictMode>{inScroller}</StrictMode> : inScroller);
      return screen.getByRole('dialog') as HTMLElement;
    }

    it('is right-aligned where the panel fits on that side', () => {
      const panel = open({});
      expect(panel.dataset.align).toBe('end');
    });

    it('is left-aligned where the viewport has no room to the left of the trigger', () => {
      const panel = open({ at: [20, 64] });
      expect(panel.dataset.align).toBe('start');
    });

    it('counts a scrolling ancestor as the edge: a trigger beside a sidebar opens rightwards', () => {
      // The viewport has 504px to the left of the trigger's right edge, but the page's scroller starts at 387, where the panel
      // would be cut off (240px right-aligned under a trigger ending at 504 begins at 264).
      const panel = open({ at: [460, 504], scroller: [387, 1280] });
      expect(panel.dataset.align).toBe('start');
    });

    it('stays right-aligned for the same trigger when nothing clips the left', () => {
      const panel = open({ at: [460, 504] });
      expect(panel.dataset.align).toBe('end');
    });

    it('is right-aligned where a scrolling ancestor leaves room', () => {
      const panel = open({ at: [760, 804], scroller: [387, 1280] });
      expect(panel.dataset.align).toBe('end');
    });

    it('does not move an explicit align for a clipping ancestor', () => {
      const panel = open({ align: 'right', at: [460, 504], scroller: [387, 1280] });
      expect(panel.dataset.align).toBe('end');
    });

    it('takes the side with more room when neither fits', () => {
      // 340px in a 375px viewport, under a trigger at 150 to 194: 194px to its left, 225px to its right.
      const panel = open({ viewport: 375, at: [150, 194], width: 340 });
      expect(panel.dataset.align).toBe('start');
    });

    it('chooses the same side under StrictMode double-invoked layout effects', () => {
      const panel = open({ at: [460, 504], scroller: [387, 1280], strict: true });
      expect(panel.dataset.align).toBe('start');
    });
  });
});
