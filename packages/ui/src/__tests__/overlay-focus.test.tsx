// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Dialog } from '../components/Dialog/Dialog';
import { Drawer } from '../components/Drawer/Drawer';
import { Sheet } from '../components/Sheet/Sheet';
import { OVERLAY_MOTION_DURATION_MS } from '../overlay-shell';

/**
 * §6.2 of the design-system specification: a modal overlay takes focus on opening, traps it, and returns it on closing. Each is
 * opened from a button, closed with Escape, and focus must be back on that button. (`Popover` is non-modal by design and takes
 * no focus.) Reduced motion is stubbed on so that closing is
 * immediate and a test does not wait for an animation.
 */
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Opener({ overlay }: { overlay: (open: boolean, close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {overlay(open, () => setOpen(false))}
    </>
  );
}

const overlays: [string, (open: boolean, close: () => void) => React.ReactNode][] = [
  [
    'Dialog',
    (open, close) => (
      <Dialog open={open} onClose={close} aria-label="Dialog">
        <button>Inside</button>
      </Dialog>
    ),
  ],
  [
    'Drawer',
    (open, close) => (
      <Drawer open={open} onClose={close} aria-label="Drawer">
        <button>Inside</button>
      </Drawer>
    ),
  ],
  [
    'Sheet',
    (open, close) => (
      <Sheet open={open} onClose={close} aria-label="Sheet">
        <button>Inside</button>
      </Sheet>
    ),
  ],
];

describe.each(overlays)('%s', (_name, overlay) => {
  it('moves focus inside on opening, and back to what opened it on closing', async () => {
    render(<Opener overlay={overlay} />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    await act(async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    // Unmounting follows on a later tick, which a busy machine can put off.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});

/** A row in a phone's drawer that opens a dialog and closes the drawer at once, as `AppFrame`'s _New …_ row does. */
function DrawerThenDialog() {
  const [drawer, setDrawer] = useState(false);
  const [dialog, setDialog] = useState(false);
  return (
    <>
      <button onClick={() => setDrawer(true)}>Open</button>
      <Drawer open={drawer} onClose={() => setDrawer(false)} aria-label="Drawer">
        <button
          onClick={() => {
            setDialog(true);
            setDrawer(false);
          }}
        >
          New list
        </button>
      </Drawer>
      <Dialog open={dialog} onClose={() => setDialog(false)} aria-label="Dialog">
        <input aria-label="Name" />
      </Dialog>
    </>
  );
}

describe('an overlay that closes as it opens another', () => {
  // With motion, the first is still leaving when the second takes focus, and gives focus back after it: that is the case that broke.
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });
  const settle = () =>
    new Promise<void>((resolve) => setTimeout(resolve, OVERLAY_MOTION_DURATION_MS + 100));

  it('leaves focus in the one that opened, which gives it back to what opened the first', async () => {
    render(<DrawerThenDialog />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    const row = screen.getByRole('button', { name: 'New list' });
    row.focus();
    await act(async () => {
      fireEvent.click(row);
    });
    // Apart from the click: what one `act` holds is applied together, and the two would never be on the screen at once.
    await act(settle);
    const dialog = screen.getByRole('dialog', { name: 'Dialog' });
    expect(screen.queryByRole('dialog', { name: 'Drawer' })).toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(true);

    // The row that opened it is gone with the drawer, so focus goes where the drawer would have put it.
    await act(async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    await act(settle);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('an overlay whose own content took focus first', () => {
  it('closes, and does not look for what opened it in itself', async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          <Drawer open={open} onClose={() => setOpen(false)} aria-label="Drawer">
            {/* As a person's screen reader or an app's own script may do it. */}
            <input aria-label="Name" ref={(field) => field?.focus()} />
          </Drawer>
        </>
      );
    }
    render(<Page />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    });
    await act(async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
