// @vitest-environment jsdom
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { movesByPage } from '../paging';
import { SourceEditor, type SourceEditorProps } from '../SourceEditor';

afterEach(cleanup);

const field = () => screen.getByRole('textbox', { name: 'Body' }) as HTMLTextAreaElement;

/** An editor whose app keeps what it is told, as an app does. */
function Kept({
  initial,
  seen,
  ...rest
}: { initial: string; seen: (value: string) => void } & Partial<SourceEditorProps>) {
  const [value, setValue] = useState(initial);
  return (
    <SourceEditor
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

const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const caret = (at: number, end = at) => field().setSelectionRange(at, end);

describe('SourceEditor', () => {
  it('is a labelled textarea with a coloured copy a screen reader passes over', () => {
    const { container } = render(<SourceEditor aria-label="Body" value={'# A\n\nb'} />);
    expect(field().tagName).toBe('TEXTAREA');
    const copy = container.querySelector('[aria-hidden="true"]');
    expect(copy?.querySelector('.heading')?.textContent).toBe('A');
    expect([...(copy?.children ?? [])].map((line) => line.textContent)).toEqual(['# A', '', 'b']);
  });

  it('draws a last empty line, so the copy is as tall as the field', () => {
    const { container } = render(<SourceEditor aria-label="Body" value={'a\n'} />);
    const lines = container.querySelector('[aria-hidden="true"]')?.children;
    expect(lines).toHaveLength(2);
    expect(lines?.[1]?.querySelector('br')).not.toBeNull();
  });

  it('tells nothing until the person types, and then keeps each line’s own bytes', () => {
    const seen = vi.fn();
    render(<Kept initial={'\uFEFFone\r\ntwo\nthree'} seen={seen} />);
    expect(field().value).toBe('one\ntwo\nthree');
    expect(seen).not.toHaveBeenCalled();
    type('one\ntwo!\nthree');
    expect(seen).toHaveBeenLastCalledWith('\uFEFFone\r\ntwo!\nthree');
    expect(field().value).toBe('one\ntwo!\nthree');
  });

  it('gives back the first bytes when the person undoes everything', () => {
    const seen = vi.fn();
    const text = 'a\r\nb\nc\rd';
    render(<Kept initial={text} seen={seen} />);
    type('a\nc\nd');
    expect(seen).toHaveBeenLastCalledWith('a\r\nc\rd');
    type('a\nb\nc\nd');
    expect(seen).toHaveBeenLastCalledWith(text);
  });

  it('compares with the text the app set, once the app sets another', () => {
    const seen = vi.fn();
    const { rerender } = render(<SourceEditor aria-label="Body" value={'a\nb'} onChange={seen} />);
    rerender(<SourceEditor aria-label="Body" value={'x\r\ny'} onChange={seen} />);
    type('x\ny!');
    expect(seen).toHaveBeenLastCalledWith('x\r\ny!');
  });

  it('shows the app’s text again when the app does not take a change', () => {
    const seen = vi.fn();
    render(<SourceEditor aria-label="Body" value="a" onChange={seen} />);
    type('ab');
    expect(seen).toHaveBeenCalledWith('ab');
    expect(field().value).toBe('a');
  });

  it('keeps its own text when it is given only a first one', () => {
    render(<SourceEditor aria-label="Body" defaultValue="a" />);
    type('ab');
    expect(field().value).toBe('ab');
  });

  it('leaves Tab to the browser', () => {
    render(<SourceEditor aria-label="Body" defaultValue="a" />);
    expect(fireEvent.keyDown(field(), { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(field(), { key: 'Tab', shiftKey: true })).toBe(true);
  });

  it('indents and outdents with Ctrl or Cmd and the brackets', () => {
    const seen = vi.fn();
    render(<Kept initial={'a\r\nb'} seen={seen} />);
    caret(0, 3);
    expect(fireEvent.keyDown(field(), { key: ']', ctrlKey: true })).toBe(false);
    expect(seen).toHaveBeenLastCalledWith('  a\r\n  b');
    fireEvent.keyDown(field(), { key: '[', metaKey: true });
    expect(seen).toHaveBeenLastCalledWith('a\r\nb');
  });

  it('goes on with a list on Enter, and puts the caret after the new marker', () => {
    const seen = vi.fn();
    render(<Kept initial="- one" seen={seen} />);
    caret(5);
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(false);
    expect(seen).toHaveBeenLastCalledWith('- one\n- ');
    expect(field().selectionStart).toBe(8);
  });

  it('leaves Enter alone in code, in plain text, with Shift, and while composing', () => {
    render(<SourceEditor aria-label="Body" defaultValue={'```\n- one'} />);
    caret(9);
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(true);
    cleanup();
    render(<SourceEditor aria-label="Body" defaultValue="- one" language="text" />);
    caret(5);
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(true);
    cleanup();
    render(<SourceEditor aria-label="Body" defaultValue="- one" />);
    caret(5);
    expect(fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })).toBe(true);
    expect(field().value).toBe('- one');
  });

  it('does not edit a text that may only be read', () => {
    const seen = vi.fn();
    render(<Kept initial="- one" seen={seen} readOnly />);
    caret(5);
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(field(), { key: ']', ctrlKey: true })).toBe(true);
    expect(seen).not.toHaveBeenCalled();
    expect(field().readOnly).toBe(true);
  });

  it('lets the caller’s key handler come first', () => {
    render(
      <SourceEditor
        aria-label="Body"
        defaultValue="- one"
        onKeyDown={(event) => event.preventDefault()}
      />,
    );
    caret(5);
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(field().value).toBe('- one');
  });

  it('drops the colours for a long text, and says so to everyone', () => {
    const { container } = render(
      <SourceEditor
        aria-label="Body"
        value="# long"
        highlightLimit={3}
        aria-describedby="hint"
        lineNumbers
      />,
    );
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    const notice = screen.getByText('This text is long, so it is shown without colours.');
    expect(field().getAttribute('aria-describedby')).toBe(`hint ${notice.id}`);
    expect((container.firstChild as HTMLElement).className).toContain('long');
    expect((container.firstChild as HTMLElement).className).not.toContain('numbered');
  });

  it('is set up for writing, and lets the caller change that', () => {
    render(<SourceEditor aria-label="Body" />);
    expect(field().getAttribute('spellcheck')).toBe('true');
    expect(field().getAttribute('autocapitalize')).toBe('off');
    expect(field().getAttribute('autocorrect')).toBe('off');
    expect(field().rows).toBe(12);
    cleanup();
    render(<SourceEditor aria-label="Body" language="text" rows={3} />);
    expect(field().getAttribute('spellcheck')).toBe('false');
    expect(field().rows).toBe(3);
  });

  it('says it is invalid, passes a ref and the caller’s class, and writes no style element', () => {
    const ref = createRef<HTMLTextAreaElement>();
    const { container } = render(
      <SourceEditor aria-label="Body" invalid ref={ref} className="mine" lineNumbers />,
    );
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(ref.current).toBe(field());
    expect((container.firstChild as HTMLElement).className).toContain('mine');
    expect(document.querySelectorAll('style')).toHaveLength(0);
    expect(container.querySelector('[style]')).toBeNull();
  });
});

describe('the page keys', () => {
  const key = (name: string, held: string[] = []) => ({
    key: name,
    altKey: held.includes('alt'),
    ctrlKey: held.includes('ctrl'),
    metaKey: held.includes('meta'),
    shiftKey: held.includes('shift'),
  });

  it('move the caret where the browser would: alone on Windows and Linux, with Option or Shift on a Mac', () => {
    for (const platform of ['Win32', 'Linux x86_64']) {
      expect(movesByPage(key('PageDown'), platform)).toBe(true);
      expect(movesByPage(key('PageUp', ['shift']), platform)).toBe(true);
      expect(movesByPage(key('PageDown', ['alt']), platform)).toBe(false);
      expect(movesByPage(key('PageDown', ['ctrl']), platform)).toBe(false);
    }
    for (const platform of ['MacIntel', 'iPad']) {
      expect(movesByPage(key('PageDown'), platform)).toBe(false);
      expect(movesByPage(key('PageDown', ['alt']), platform)).toBe(true);
      expect(movesByPage(key('PageUp', ['shift']), platform)).toBe(true);
      expect(movesByPage(key('PageDown', ['meta']), platform)).toBe(false);
    }
    expect(movesByPage(key('ArrowDown'), 'Win32')).toBe(false);
  });

  it('are left to the browser in a long text, whose field scrolls itself', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    render(<SourceEditor aria-label="Body" defaultValue={'a\nb'} highlightLimit={1} />);
    expect(fireEvent.keyDown(field(), { key: 'PageDown' })).toBe(true);
    cleanup();
    render(<SourceEditor aria-label="Body" defaultValue={'a\nb'} readOnly />);
    caret(0);
    // A text that may only be read is still paged through.
    expect(fireEvent.keyDown(field(), { key: 'PageDown' })).toBe(false);
    expect(field().selectionStart).toBe(2);
    vi.restoreAllMocks();
  });
});
