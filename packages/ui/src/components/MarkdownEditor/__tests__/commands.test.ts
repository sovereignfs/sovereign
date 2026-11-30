// @vitest-environment jsdom
/**
 * The rich view's commands, keys and typed Markdown, in a real ProseMirror view, judged by the Markdown they make.
 */
import { undo } from 'prosemirror-history';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { addRowBefore, deleteRow } from 'prosemirror-tables';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openMarkdown, writeMarkdown } from '../../../markdown/check';
import { schema } from '../../../markdown/schema';
import {
  blockStyle,
  cellBelow,
  hardBreak,
  insertImage,
  insertRule,
  insertTable,
  isQuoted,
  linkAt,
  listKind,
  markIsOn,
  setLink,
  setStyle,
  toggle,
  toggleList,
  toggleQuote,
  toggleTick,
} from '../commands';
import { plugins } from '../plugins';
import { drawNothing } from './dom';

beforeAll(drawNothing);
const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});

const MARK = '\uE000';

/** A view on a text: the caret where `^` is (or at its end), a selection from one `^` to a second. */
function open(marked: string, link = vi.fn()) {
  const opened = openMarkdown(marked.replace(/\^/g, ''));
  expect(opened.issues).toEqual([]);
  // The places are read with a letter of no alphabet standing at each, and the letters taken out again.
  const placed = openMarkdown(marked.replace(/\^/g, MARK));
  const view: EditorView = new EditorView(
    document.body.appendChild(document.createElement('div')),
    {
      state: EditorState.create({ doc: placed.doc, plugins: plugins({ link }) }),
    },
  );
  views.push(view);
  const places: number[] = [];
  view.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (
      let at = node.text?.indexOf(MARK) ?? -1;
      at >= 0;
      at = node.text?.indexOf(MARK, at + 1) ?? -1
    ) {
      places.push(pos + at - places.length);
    }
  });
  const tr = view.state.tr;
  for (const place of places) tr.delete(place, place + 1);
  tr.setSelection(
    places.length > 0
      ? TextSelection.create(tr.doc, places[0] as number, places[1])
      : TextSelection.atEnd(tr.doc),
  );
  view.updateState(
    EditorState.create({ doc: tr.doc, selection: tr.selection, plugins: view.state.plugins }),
  );
  const text = () => writeMarkdown(view.state.doc, opened.format);
  const run = (command: Command) => command(view.state, (tr) => view.dispatch(tr), view);
  /** Types as a person does, so that the typed Markdown rules see it. */
  const type = (typed: string) => {
    for (const char of typed) {
      const { from, to } = view.state.selection;
      const insert = () => view.state.tr.insertText(char, from, to);
      if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, char, insert))) {
        view.dispatch(insert());
      }
    }
  };
  const press = (key: string, held: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, ...held });
    return !!view.someProp('handleKeyDown', (handle) => handle(view, event));
  };
  return { view, text, run, type, press, link };
}

describe('marks and blocks', () => {
  it('marks a selection, and says what is on', () => {
    const { view, text, run } = open('say ^this^ now\n');
    run(toggle('strong'));
    expect(text()).toBe('say **this** now\n');
    expect(markIsOn(view.state, schema.marks.strong)).toBe(true);
    run(toggle('strong'));
    expect(text()).toBe('say this now\n');
    run(toggle('em'));
    run(toggle('strike'));
    expect(text()).toBe('say *~~this~~* now\n');
  });

  it('makes headings, code and paragraphs, and says which a block is', () => {
    const { view, text, run } = open('Ti^tle\n');
    run(setStyle(3));
    expect(text()).toBe('### Title\n');
    expect(blockStyle(view.state)).toBe(3);
    run(setStyle('code'));
    expect(text()).toBe('```\nTitle\n```\n');
    expect(blockStyle(view.state)).toBe('code');
    run(setStyle('paragraph'));
    expect(text()).toBe('Title\n');
  });

  it('makes lists, turns one kind into another, and takes the text out again', () => {
    const { view, text, run } = open('o^ne\n');
    run(toggleList('bullet'));
    expect(text()).toBe('- one\n');
    expect(listKind(view.state)).toBe('bullet');
    run(toggleList('ordered'));
    expect(text()).toBe('1. one\n');
    // Boxes go on the list there is.
    run(toggleList('task'));
    expect(text()).toBe('1. [ ] one\n');
    expect(listKind(view.state)).toBe('task');
    run(toggleTick);
    expect(text()).toBe('1. [x] one\n');
    run(toggleList('bullet'));
    expect(text()).toBe('- one\n');
    run(toggleList('bullet'));
    expect(text()).toBe('one\n');
    expect(listKind(view.state)).toBeUndefined();
  });

  it('makes a task list in one step, which one undo takes back', () => {
    const { text, run } = open('o^ne\n');
    run(toggleList('task'));
    expect(text()).toBe('- [ ] one\n');
    run(undo);
    expect(text()).toBe('one\n');
  });

  it('quotes and unquotes', () => {
    const { view, text, run } = open('sa^id\n');
    run(toggleQuote);
    expect(text()).toBe('> said\n');
    expect(isQuoted(view.state)).toBe(true);
    run(toggleQuote);
    expect(text()).toBe('said\n');
  });

  it('inserts a rule, an image and a line break', () => {
    const rule = open('end^\n');
    rule.run(insertRule);
    rule.type('on');
    expect(rule.text()).toBe('end\n\n---\n\non\n');
    const image = open('see ^\n');
    image.run(insertImage('a b.png', 'A', ''));
    expect(image.text()).toBe('see ![A](<a b.png>)\n');
    const broken = open('one^two\n');
    broken.run(hardBreak);
    expect(broken.text()).toBe('one\\\ntwo\n');
    // A heading is one line.
    const heading = open('# one^\n');
    expect(heading.run(hardBreak)).toBe(false);
  });
});

describe('links', () => {
  it('links a selection, reads the link round the caret, changes it and takes it off', () => {
    const { view, text, run } = open('see ^here^ now\n');
    run(setLink(linkAt(view.state), 'a.md', 'T', ''));
    expect(text()).toBe('see [here](a.md "T") now\n');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 7)));
    expect(linkAt(view.state)).toMatchObject({
      exists: true,
      href: 'a.md',
      title: 'T',
      text: 'here',
    });
    run(setLink(linkAt(view.state), 'b.md', '', ''));
    expect(text()).toBe('see [here](b.md) now\n');
    run(setLink(linkAt(view.state), '', '', ''));
    expect(text()).toBe('see here now\n');
  });

  it('writes the text of a link made with nothing selected', () => {
    const { view, text, run } = open('go ^\n');
    run(setLink(linkAt(view.state), 'https://example.org', '', 'there'));
    expect(text()).toBe('go [there](https://example.org)\n');
  });

  it('puts no link in code', () => {
    const { view, run } = open('```\nco^de\n```\n');
    expect(run(setLink(linkAt(view.state), 'a', '', ''))).toBe(false);
  });
});

describe('lines, quotes and blocks put in', () => {
  it.each([
    ['broken by itself', 'one\ntwo^\n'],
    ['broken hard', 'one\\\ntwo^\n'],
  ])('keeps the lines of a text made code, %s', (_name, source) => {
    const { text, run } = open(source);
    run(setStyle('code'));
    expect(text()).toBe('```\none\ntwo\n```\n');
  });

  it('puts a quote round whole lists, and inside the one item the selection is in', () => {
    const both = open('- ^a\n- b^\n');
    both.run(toggleQuote);
    expect(both.text()).toBe('> - a\n> - b\n');
    const one = open('- a\n- b^\n');
    one.run(toggleQuote);
    expect(one.text()).toBe('- a\n- > b\n');
  });

  it('puts a rule and a table in from inside words with a mark', () => {
    const rule = open('**bo^ld**\n');
    expect(rule.run(insertRule)).toBe(true);
    expect(rule.text()).toBe('**bo**\n\n---\n\n**ld**\n');
    const table = open('*bo^ld*\n');
    expect(table.run(insertTable)).toBe(true);
    expect(table.text()).toBe('*bo*\n\n|  |  |\n| --- | --- |\n|  |  |\n\n*ld*\n');
  });
});

describe('what is pasted', () => {
  const paste = (source: string, html: string) => {
    const opened = open(source);
    opened.view.pasteHTML(html);
    return opened;
  };

  it('is not made a link to an address that runs', () => {
    const { text } = paste(
      '',
      '<p><a href="javascript:alert(1)">one</a> <a href=" Java\tScript:x">two</a> ' +
        '<a href="data:text/html,x">three</a> <a data-href="vbscript:x">four</a> ' +
        '<a href="https://example.org">five</a> <a href="matrix:r/a">six</a></p>',
    );
    expect(text()).toBe('one two three four [five](https://example.org) [six](matrix:r/a)\n');
  });

  it('keeps one line one line, in a heading and a table’s cell, in the view as in the text', () => {
    const heading = paste('# a^\n', 'b<br>c');
    expect(heading.text()).toBe('# ab c\n');
    expect(heading.view.dom.querySelector('h1 br:not(.ProseMirror-trailingBreak)')).toBeNull();
    const cell = paste('| a |\n| - |\n| b^ |\n', 'c<br>d');
    expect(cell.text()).toContain('| bc d');
    expect(cell.view.dom.querySelector('td br:not(.ProseMirror-trailingBreak)')).toBeNull();
    // A line break that is a character, as code moved into a heading brings.
    const lines = open('# a^\n');
    lines.view.dispatch(lines.view.state.tr.insertText('b\nc'));
    expect(lines.view.state.doc.textContent).toBe('ab c');
    expect(lines.text()).toBe('# ab c\n');
    // A heading underlined may be of two lines.
    const underlined = open('a\\\nb^\n===\n');
    underlined.type('c');
    expect(underlined.text()).toBe('a\\\nbc\n===\n');
  });

  it('takes of an image and a cell only what Markdown can say', () => {
    const { view, text } = paste(
      '',
      '<table><tr><th style="text-align:justify">a</th><th style="text-align:right">b</th></tr>' +
        '<tr><td><img>c</td><td><img src="d.png" alt="d"></td></tr></table>',
    );
    expect(text()).toBe('| a | b |\n| --- | --: |\n| c | ![d](d.png) |\n');
    expect(view.dom.querySelector('[data-align="justify"]')).toBeNull();
  });
});

describe('tables', () => {
  it('inserts one, goes through its cells with Tab, and down with Enter, adding a row at the end', () => {
    const { text, run, type, press } = open('start^\n');
    run(insertTable);
    type('a');
    press('Tab');
    type('b');
    press('Tab');
    type('1');
    press('Enter');
    type('2');
    expect(text()).toBe('start\n\n| a | b |\n| --- | --- |\n| 1 |  |\n| 2 |  |\n');
    expect(run(cellBelow)).toBe(true);
  });

  it('keeps one header row, and a column’s alignment, however rows change', () => {
    const { view, text, run } = open('| a | b |\n| :- | -: |\n| 1^ | 2 |\n');
    run(addRowBefore);
    expect(text()).toBe('| a | b |\n| :- | -: |\n|  |  |\n| 1 | 2 |\n');
    // The new row's cells stand as their columns do.
    expect(view.dom.querySelectorAll('[data-align="right"]')).toHaveLength(3);
    const above = open('| a^ | b |\n| :- | -: |\n| 1 | 2 |\n');
    above.run(addRowBefore);
    // The new row heads the table, and the columns are aligned as before.
    expect(above.text()).toBe('|  |  |\n| :- | -: |\n| a | b |\n| 1 | 2 |\n');
    const header = open('| a^ | b |\n| :- | -: |\n| 1 | 2 |\n');
    header.run(deleteRow);
    // The next row heads the table now.
    expect(header.text()).toBe('| 1 | 2 |\n| :- | -: |\n');
  });

  it('lets Tab leave at the last cell, and anywhere after Escape', () => {
    const { press, type } = open('| a | b |\n| - | - |\n| 1 | 2^ |\n');
    expect(press('Tab')).toBe(false);
    const inside = open('| a^ | b |\n| - | - |\n| 1 | 2 |\n');
    inside.press('Escape');
    expect(inside.press('Tab')).toBe(false);
    // Any other key takes that back.
    inside.press('Escape');
    inside.press('ArrowRight');
    expect(inside.press('Tab')).toBe(true);
    type('');
  });
});

describe('typed Markdown', () => {
  const typed: [string, string][] = [
    ['## Two', '## Two\n'],
    ['- item', '- item\n'],
    ['* item', '* item\n'],
    ['3) item', '3) item\n'],
    ['> said', '> said\n'],
    ['```code', '```\ncode\n```\n'],
    ['---after', '---\n\nafter\n'],
    ['- [ ] to do', '- [ ] to do\n'],
    ['- [x] done', '- [x] done\n'],
  ];

  it.each(typed)('makes what %s says', (keys, expected) => {
    const { text, type } = open('');
    type(keys);
    expect(text()).toBe(expected);
  });

  it('gives back what was typed when Backspace follows at once', () => {
    const { view, type, press } = open('');
    type('# ');
    expect(view.state.doc.firstChild?.type.name).toBe('heading');
    press('Backspace');
    expect(view.state.doc.textContent).toBe('# ');
  });
});

describe('keys', () => {
  it('go on with a list on Enter, a box unticked, and indent with Tab', () => {
    const { text, type, press } = open('- [x] a^\n');
    press('Enter');
    type('b');
    expect(text()).toBe('- [x] a\n- [ ] b\n');
    press('Tab');
    expect(text()).toBe('- [x] a\n  - [ ] b\n');
    press('Tab', { shiftKey: true });
    expect(text()).toBe('- [x] a\n- [ ] b\n');
  });

  it('do the toolbar’s work with Ctrl', () => {
    const { text, press, link } = open('^word^\n');
    // jsdom reads as neither Mac nor not: Mod is Ctrl.
    const mod = { ctrlKey: true };
    press('b', mod);
    press('i', mod);
    expect(text()).toBe('**_word_**\n');
    press('b', mod);
    press('i', mod);
    press('2', { ...mod, altKey: true });
    expect(text()).toBe('## word\n');
    press('0', { ...mod, altKey: true });
    press('8', { ...mod, shiftKey: true });
    expect(text()).toBe('- word\n');
    press('z', mod);
    expect(text()).toBe('word\n');
    press('k', mod);
    expect(link).toHaveBeenCalled();
  });

  it('leave Tab to the browser outside a list and a table', () => {
    const { press } = open('plain^\n');
    expect(press('Tab')).toBe(false);
  });
});
