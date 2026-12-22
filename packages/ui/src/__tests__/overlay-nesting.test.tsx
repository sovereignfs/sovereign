// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Dialog } from '../components/Dialog/Dialog';
import { Drawer } from '../components/Drawer/Drawer';
import { Menu, type MenuEntry } from '../components/Menu/Menu';

/**
 * Overlays that stand on Base UI, and overlays that do not, one over the other: Escape closes the one on top and no other, and focus
 * goes back a step at a time.
 */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  Element.prototype.setPointerCapture ??= () => undefined;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function ActionsMenu({ items }: { items?: MenuEntry[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      aria-label="Actions"
      items={
        items ?? [
          { type: 'label', label: 'List' },
          { label: 'Rename', onSelect: () => undefined },
          { label: 'Share', onSelect: () => undefined, disabled: true },
          { type: 'separator' },
          { label: 'Delete', onSelect: () => undefined },
        ]
      }
      trigger={<button onClick={() => setOpen((now) => !now)}>Actions</button>}
    />
  );
}

const press = (key: string) =>
  act(async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key });
  });
async function openWith(name: string) {
  const button = screen.getByRole('button', { name });
  button.focus();
  await act(async () => {
    fireEvent.click(button);
  });
  return button;
}

const outer: [string, (open: boolean, close: () => void) => React.ReactNode][] = [
  [
    'Dialog',
    (open, close) => (
      <Dialog open={open} onClose={close} aria-label="Outer">
        <ActionsMenu />
      </Dialog>
    ),
  ],
  [
    'Drawer',
    (open, close) => (
      <Drawer open={open} onClose={close} aria-label="Outer">
        <ActionsMenu />
      </Drawer>
    ),
  ],
];

describe.each(outer)('a menu in a %s', (_name, overlay) => {
  it('is closed by Escape first, and gives focus back a step at a time', async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          {overlay(open, () => setOpen(false))}
        </>
      );
    }
    render(<Page />);
    const opener = await openWith('Open');
    const trigger = await openWith('Actions');
    const menu = await screen.findByRole('menu', { name: 'Actions' });
    await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));

    await press('Escape');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Outer' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(trigger));

    await press('Escape');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});

describe('a menu', () => {
  it('moves with the arrow keys, Home and End, past a disabled item or onto it, and round at the ends', async () => {
    render(<ActionsMenu />);
    await openWith('Actions');
    const item = (name: string) => screen.getByRole('menuitem', { name });
    await waitFor(() =>
      expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true),
    );
    await press('Home');
    await waitFor(() => expect(document.activeElement).toBe(item('Rename')));
    await press('End');
    await waitFor(() => expect(document.activeElement).toBe(item('Delete')));
    await press('ArrowDown');
    await waitFor(() => expect(document.activeElement).toBe(item('Rename')));
    await press('ArrowUp');
    await waitFor(() => expect(document.activeElement).toBe(item('Delete')));
  });

  it('leaves focus in the dialog an item opened, which gives it back to the trigger', async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <ActionsMenu items={[{ label: 'Rename', onSelect: () => setOpen(true) }]} />
          <Dialog open={open} onClose={() => setOpen(false)} aria-label="Rename the list">
            <input aria-label="Name" />
          </Dialog>
        </>
      );
    }
    render(<Page />);
    const trigger = await openWith('Actions');
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    });
    const dialog = await screen.findByRole('dialog', { name: 'Rename the list' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(dialog.contains(document.activeElement)).toBe(true);

    await press('Escape');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('is opened and closed by its trigger, and does not close and open again in one press', async () => {
    render(<ActionsMenu />);
    const trigger = await openWith('Actions');
    expect(await screen.findByRole('menu')).toBeTruthy();
    await act(async () => {
      fireEvent.pointerDown(trigger);
      fireEvent.mouseDown(trigger);
      fireEvent.click(trigger);
    });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });
});
