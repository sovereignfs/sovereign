// @vitest-environment jsdom
import { useState, type FormEvent } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MarkdownEditor, type MarkdownEditorProps } from '../MarkdownEditor';
import { drawNothing } from './dom';

beforeAll(drawNothing);
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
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

/** An editor whose app keeps what it is told, as an app does. */
function Kept({
  initial,
  seen,
  ...rest
}: { initial: string; seen: (value: string) => void } & Partial<MarkdownEditorProps>) {
  const [value, setValue] = useState(initial);
  return (
    <MarkdownEditor
      aria-label="Body"
      {...rest}
      value={value}
      onChange={(next) => {
        seen(next);
        setValue(next);
      }}
    />
  );
}

const body = () => screen.getByRole('textbox', { name: 'Body' });
const toolbar = () => screen.getByRole('toolbar', { name: 'Formatting' });
const tool = (name: string | RegExp) => within(toolbar()).getByRole('button', { name });
const press = (element: HTMLElement) => act(() => void fireEvent.click(element));
const view = (name: 'Rich' | 'Markdown') => press(screen.getByRole('radio', { name }));
const style = async (name: string) => {
  await press(tool(/^Block style/));
  await press(screen.getByRole('menuitemradio', { name }));
};

describe('MarkdownEditor', () => {
  it('shows the text in a labelled rich view, and tells nothing until the person changes it', () => {
    const seen = vi.fn();
    const { container } = render(<Kept initial={'# Title\r\n\r\n- _one_\r\n'} seen={seen} />);
    expect(body().getAttribute('contenteditable')).toBe('true');
    expect(body().querySelector('h1')?.textContent).toBe('Title');
    expect(body().querySelector('li em')?.textContent).toBe('one');
    expect(body().getAttribute('aria-multiline')).toBe('true');
    expect(seen).not.toHaveBeenCalled();
    expect(container.querySelectorAll('style')).toHaveLength(0);
  });

  it('writes a change into the text in the text’s own bytes, and undoes to the first ones', async () => {
    const seen = vi.fn();
    const text = '﻿Title\r\n\r\nMore _words_\r\n';
    render(<Kept initial={text} seen={seen} />);
    await style('Heading 2');
    expect(seen).toHaveBeenLastCalledWith('﻿## Title\r\n\r\nMore _words_\r\n');
    await press(tool('Undo'));
    expect(seen).toHaveBeenLastCalledWith(text);
  });

  it('switches between the two views of one text', async () => {
    const seen = vi.fn();
    const changed = vi.fn();
    render(<Kept initial="one" seen={seen} onViewChange={changed} />);
    await view('Markdown');
    expect(changed).toHaveBeenLastCalledWith('markdown');
    const source = body() as HTMLTextAreaElement;
    expect(source.tagName).toBe('TEXTAREA');
    expect(source.value).toBe('one');
    expect(screen.queryByRole('toolbar')).toBeNull();
    await act(async () => void fireEvent.change(source, { target: { value: '## two' } }));
    await view('Rich');
    expect(body().querySelector('h2')?.textContent).toBe('two');
    expect(seen).toHaveBeenLastCalledWith('## two');
  });

  it('takes the view from the app when the app gives it', async () => {
    const changed = vi.fn();
    const { rerender } = render(
      <MarkdownEditor aria-label="Body" value="a" view="markdown" onViewChange={changed} />,
    );
    await view('Rich');
    expect(changed).toHaveBeenCalledWith('rich');
    expect(body().tagName).toBe('TEXTAREA');
    rerender(<MarkdownEditor aria-label="Body" value="a" view="rich" onViewChange={changed} />);
    expect(body().tagName).toBe('DIV');
  });

  it('shows a text it cannot hold read only, says why, and offers the Markdown view', async () => {
    const seen = vi.fn();
    render(<Kept initial={'<b>a</b>\n\nb[^1]\n\n[^1]: c\n\n<hr>\n\n<br>\n'} seen={seen} />);
    expect(body().getAttribute('contenteditable')).toBe('false');
    expect(body().getAttribute('aria-readonly')).toBe('true');
    expect(body().getAttribute('tabindex')).toBe('0');
    expect(screen.queryByRole('toolbar')).toBeNull();
    const reasons = screen.getByRole('status');
    expect(reasons.textContent).toContain('Shown read only: the rich view would change this text.');
    const listed = within(reasons)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    // The first three places, each once.
    expect(listed).toEqual(['Line 1: Raw HTML.', 'Line 3: A footnote.', 'Line 5: A footnote.']);
    expect(reasons.textContent).toMatch(/And \d+ more\./);
    // Raw HTML is text on the page, never markup.
    expect(body().querySelector('b')).toBeNull();
    expect(body().textContent).toContain('<hr>');
    await press(within(reasons).getByRole('button', { name: 'Edit as Markdown' }));
    expect(body().tagName).toBe('TEXTAREA');
    expect(seen).not.toHaveBeenCalled();
  });

  it('checks the text again each time the rich view is shown', async () => {
    render(<Kept initial="<b>a</b>" seen={() => {}} />);
    await view('Markdown');
    await act(async () => void fireEvent.change(body(), { target: { value: '**a**' } }));
    await view('Rich');
    expect(screen.queryByRole('status')).toBeNull();
    expect(body().getAttribute('contenteditable')).toBe('true');
  });

  it('takes a text the app sets anew, and keeps its own place when the app echoes it', async () => {
    const seen = vi.fn();
    const { rerender } = render(<MarkdownEditor aria-label="Body" value="one" onChange={seen} />);
    const first = body();
    rerender(<MarkdownEditor aria-label="Body" value="<i>two</i>" onChange={seen} />);
    expect(body()).toBe(first);
    expect(body().textContent).toContain('<i>');
    expect(body().getAttribute('contenteditable')).toBe('false');
    rerender(<MarkdownEditor aria-label="Body" value="three" onChange={seen} />);
    expect(body().textContent).toBe('three');
    expect(body().getAttribute('contenteditable')).toBe('true');
    expect(seen).not.toHaveBeenCalled();
  });

  it('only shows a text that may only be read', async () => {
    const { rerender } = render(<MarkdownEditor aria-label="Body" value="- [ ] a" readOnly />);
    expect(body().getAttribute('contenteditable')).toBe('false');
    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect((screen.getByRole('checkbox', { name: 'Done' }) as HTMLInputElement).disabled).toBe(
      true,
    );
    await view('Markdown');
    expect((body() as HTMLTextAreaElement).readOnly).toBe(true);
    await view('Rich');
    rerender(<MarkdownEditor aria-label="Body" value="- [ ] a" />);
    expect(body().getAttribute('contenteditable')).toBe('true');
    expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(false);
  });

  it('ticks a task, which is one change of one character', async () => {
    const seen = vi.fn();
    render(<Kept initial={'* [ ] a\n* [ ] b\n'} seen={seen} />);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes[1]?.getAttribute('tabindex')).toBe('-1');
    await press(boxes[1] as HTMLElement);
    expect(seen).toHaveBeenLastCalledWith('* [ ] a\n* [x] b\n');
  });

  it('previews an image only with the address the app gives, and never loads the text’s own', () => {
    const source = vi.fn((path: string) => (path === './a.png' ? '/media/a.png' : null));
    const { container, rerender } = render(
      <MarkdownEditor
        aria-label="Body"
        value={'![A](./a.png "T") ![B](https://tracker.example/b.png) ![](c.png)'}
        imageSrc={source}
      />,
    );
    const pictures = container.querySelectorAll('img:not(.ProseMirror-separator)');
    expect([...pictures].map((picture) => picture.getAttribute('src'))).toEqual(['/media/a.png']);
    expect(screen.getByRole('img', { name: 'B' }).textContent).toBe('B');
    expect(screen.getByRole('img', { name: 'Image without a description' })).toBeTruthy();
    expect(container.innerHTML).not.toContain('src="https://tracker.example');
    // Without a way to get an address, nothing is loaded at all.
    rerender(<MarkdownEditor aria-label="Body" value={'![A](./a.png "T")'} />);
    expect(container.querySelector('img[src]')).toBeNull();
    expect(screen.getByRole('img', { name: 'A' })).toBeTruthy();
  });

  it('never follows a link, and puts no address that runs in the page', () => {
    render(
      <MarkdownEditor aria-label="Body" value="[a](https://example.org) [b](javascript:alert)" />,
    );
    const [safe, unsafe] = [...body().querySelectorAll('a')];
    expect(safe?.getAttribute('href')).toBe('https://example.org');
    expect(unsafe?.hasAttribute('href')).toBe(false);
    expect(fireEvent.click(safe as HTMLElement)).toBe(false);
  });

  it('has a toolbar that is one stop for Tab, with the arrows between its buttons', async () => {
    render(<MarkdownEditor aria-label="Body" value="a" />);
    const buttons = within(toolbar()).getAllByRole('button');
    const stops = () => buttons.filter((button) => button.tabIndex === 0);
    expect(stops()).toEqual([buttons[0]]);
    act(() => buttons[0]?.focus());
    fireEvent.keyDown(buttons[0] as HTMLElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttons[1]);
    expect(stops()).toEqual([buttons[1]]);
    fireEvent.keyDown(buttons[1] as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(buttons[0] as HTMLElement, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('says what is on where the caret is, and what cannot be done there', () => {
    render(<MarkdownEditor aria-label="Body" value={'```\ncode\n```\n'} />);
    expect(tool('Block style: Code block')).toBeTruthy();
    expect(tool('Bold').getAttribute('aria-disabled')).toBe('true');
    expect(tool('Undo').getAttribute('aria-disabled')).toBe('true');
    expect(tool('Bulleted list').getAttribute('aria-pressed')).toBe('false');
  });

  it('makes lists and a quote from the toolbar', async () => {
    const seen = vi.fn();
    render(<Kept initial="a" seen={seen} />);
    await press(tool('Numbered list'));
    expect(seen).toHaveBeenLastCalledWith('1. a');
    expect(tool('Numbered list').getAttribute('aria-pressed')).toBe('true');
    await press(tool('Task list'));
    expect(seen).toHaveBeenLastCalledWith('1. [ ] a');
    await press(tool('Quote'));
    expect(seen).toHaveBeenLastCalledWith('1. > a');
  });

  it('links through a dialog: the address, the words and a title', async () => {
    const seen = vi.fn();
    render(<Kept initial={'see \n'} seen={seen} />);
    await press(tool('Link'));
    const dialog = screen.getByRole('dialog', { name: 'Link' });
    expect(within(dialog).queryByRole('button', { name: 'Remove link' })).toBeNull();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Address/ }), {
      target: { value: ' https://example.org ' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Text/ }), {
      target: { value: 'here' },
    });
    await press(within(dialog).getByRole('button', { name: 'Apply' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seen).toHaveBeenLastCalledWith('[here](https://example.org)see \n');
  });

  it('removes the link the caret is in', async () => {
    const seen = vi.fn();
    render(<Kept initial="[here](a.md)" seen={seen} />);
    await press(tool('Link'));
    const dialog = screen.getByRole('dialog', { name: 'Link' });
    expect(
      (within(dialog).getByRole('textbox', { name: /Address/ }) as HTMLInputElement).value,
    ).toBe('a.md');
    await press(within(dialog).getByRole('button', { name: 'Remove link' }));
    expect(seen).toHaveBeenLastCalledWith('here');
  });

  it('inserts an image through a dialog, and not without an address', async () => {
    const seen = vi.fn();
    render(<Kept initial="" seen={seen} />);
    await press(tool('Image'));
    const dialog = screen.getByRole('dialog', { name: 'Image' });
    await press(within(dialog).getByRole('button', { name: 'Insert' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Address/ }), {
      target: { value: 'a.png' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Description/ }), {
      target: { value: 'A' },
    });
    await press(within(dialog).getByRole('button', { name: 'Insert' }));
    expect(seen).toHaveBeenLastCalledWith('![A](a.png)\n');
  });

  it('inserts a table, then offers what can be done to it', async () => {
    const seen = vi.fn();
    render(<Kept initial="a" seen={seen} />);
    await press(tool('Insert table'));
    // Before the paragraph the caret is at the start of.
    expect(seen).toHaveBeenLastCalledWith('|  |  |\n| --- | --- |\n|  |  |\n\na');
    await press(tool('Table options'));
    await press(screen.getByRole('menuitem', { name: 'Add column right' }));
    expect(seen).toHaveBeenLastCalledWith('|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n\na');
    await press(tool('Table options'));
    await press(screen.getByRole('menuitem', { name: 'Delete table' }));
    expect(seen).toHaveBeenLastCalledWith('a');
  });

  it('keeps its dialogs’ forms from the app’s own form', async () => {
    const submitted = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={submitted}>
        <MarkdownEditor aria-label="Body" defaultValue="a" />
      </form>,
    );
    for (const name of ['Link', 'Image']) {
      await press(tool(name));
      const dialog = screen.getByRole('dialog', { name });
      fireEvent.change(within(dialog).getByRole('textbox', { name: /Address/ }), {
        target: { value: 'a.md' },
      });
      await act(async () => void fireEvent.submit(dialog.querySelector('form') as HTMLElement));
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(submitted).not.toHaveBeenCalled();
  });

  it('changes nothing from a dialog opened on a text the app has since replaced', async () => {
    const seen = vi.fn();
    const { rerender } = render(
      <MarkdownEditor aria-label="Body" value="[a long link](a.md)" onChange={seen} />,
    );
    await press(tool('Link'));
    // Long enough that the old places are places in it too.
    const other = 'another text, longer than the link was';
    rerender(<MarkdownEditor aria-label="Body" value={other} onChange={seen} />);
    await press(
      within(screen.getByRole('dialog', { name: 'Link' })).getByRole('button', { name: 'Apply' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seen).not.toHaveBeenCalled();
    expect(body().textContent).toBe(other);
  });

  it('draws an image again only when its address is another', () => {
    const picture = () => body().querySelector('img:not(.ProseMirror-separator)');
    const editor = (address: string) => (
      // A new function each time, as an app may well give.
      <MarkdownEditor aria-label="Body" value="![A](a.png)" imageSrc={() => address} />
    );
    const { rerender } = render(editor('/one.png'));
    const first = picture();
    rerender(editor('/one.png'));
    expect(picture()).toBe(first);
    rerender(editor('/two.png'));
    expect(picture()?.getAttribute('src')).toBe('/two.png');
  });

  it('keeps the caller’s class, and removes everything with it', () => {
    const { container, unmount } = render(
      <MarkdownEditor aria-label="Body" defaultValue="a" className="mine" />,
    );
    expect((container.firstChild as HTMLElement).className).toContain('mine');
    unmount();
    expect(document.querySelector('.ProseMirror')).toBeNull();
  });
});
