/**
 * What the rich editor writes after a person's change: only the block changed is written again, new things in one usual form, and
 * whatever is typed reads back as it was typed.
 */
import {
  chainCommands,
  joinBackward,
  joinForward,
  lift,
  setBlockType,
  splitBlock,
  toggleMark,
  wrapIn,
} from 'prosemirror-commands';
import type { Node as PMNode } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { EditorState, TextSelection, type Command, type Transaction } from 'prosemirror-state';
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow } from 'prosemirror-tables';
import { describe, expect, it } from 'vitest';
import { openMarkdown, writeMarkdown } from '../check';
import { meaning } from '../meaning';
import { parseMarkdown } from '../parse';
import { schema } from '../schema';
import { serializeMarkdown } from '../serialize';

/** A document that writes nearly everything its own way. */
const UNUSUAL = [
  'Title',
  '=====',
  '',
  'Some _em_, __strong__ and a snake_case with \\*stars\\* &amp; more.',
  'A second line.',
  '',
  '* first',
  '* second',
  '    * nested four in',
  '',
  '3) three',
  '4) four',
  '',
  '>quoted bare',
  '',
  '~~~~js {1}',
  'const a = 1;',
  '~~~~',
  '',
  '| left | right |',
  '| :--- | ----: |',
  '| a    |     b |',
  '',
  '',
  '- [X] done',
  '',
  '***',
  '',
  "A [link](<a b.md> 't') and www.example.com and ``co`de``.",
  '',
].join('\r\n');

/** The place in the document just before the first appearance of `text`. */
function find(doc: PMNode, text: string): number {
  let found = -1;
  doc.descendants((node, pos) => {
    const at = node.isText ? (node.text ?? '').indexOf(text) : -1;
    if (found < 0 && at >= 0) found = pos + at;
  });
  if (found < 0) throw new Error(`no ${text}`);
  return found;
}

function edit(source: string, change: (state: EditorState) => Transaction): string {
  const opened = openMarkdown(source);
  expect(opened.editable).toBe(true);
  const state = EditorState.create({ doc: opened.doc });
  return writeMarkdown(change(state).doc, opened.format);
}

describe('a change in one place', () => {
  const changes: [string, string, string][] = [
    ['a word of a heading', 'Title', 'xTitle'],
    ['a paragraph with escapes', 'second line', 'xsecond line'],
    ['a list item', 'first', 'xfirst'],
    ['a nested item', 'nested', 'xnested'],
    ['a numbered item', 'four', 'xfour'],
    ['a quote', 'quoted', 'xquoted'],
    ['code', 'const', 'xconst'],
    ['a task', 'done', 'xdone'],
    ['a paragraph with a link', 'A ', 'xA '],
  ];

  it.each(changes)('changes only the line it is in: %s', (_name, before, after) => {
    const made = edit(UNUSUAL, (state) => state.tr.insertText('x', find(state.doc, before)));
    expect(made).toBe(UNUSUAL.replace(before, after));
  });

  it('lines a lined-up table up again, and changes nothing else', () => {
    const made = edit(UNUSUAL, (state) => {
      let at = -1;
      state.doc.descendants((node, pos) => {
        if (at < 0 && node.type.name === 'table_cell') at = pos + 1;
      });
      return state.tr.insertText('wider ', at);
    });
    expect(made).toBe(
      UNUSUAL.replace(
        '| left | right |\r\n| :--- | ----: |\r\n| a    |     b |',
        '| left    | right |\r\n| :------ | ----: |\r\n| wider a |     b |',
      ),
    );
  });

  it('gives the text back byte for byte when the change is taken out again', () => {
    const made = edit(UNUSUAL, (state) => {
      const at = find(state.doc, 'second');
      const tr = state.tr.insertText('x', at);
      return tr.delete(at, at + 1);
    });
    expect(made).toBe(UNUSUAL);
  });
});

describe('what is put beside what the source wrote', () => {
  const reads = (text: string) => expect(openMarkdown(text).issues).toEqual([]);
  const marked = (text: string, ...names: ('em' | 'strong')[]) =>
    schema.text(
      text,
      names.map((name) => schema.mark(name)),
    );

  it('writes a character beside emphasis as a reference where it must, and nothing of its own', () => {
    const after = edit('a&#x69;\n', (state) =>
      state.tr.insert(state.doc.content.size - 1, [
        marked('both', 'em', 'strong'),
        schema.text('after'),
      ]),
    );
    expect(after).toBe('a&#x69;**_both_**&#x61;fter\n');
    reads(after);
    const before = edit('x &amp; y\n', (state) => state.tr.insert(3, marked('b.', 'em')));
    expect(before).toBe('x *b.*&amp; y\n');
    reads(before);
  });

  it.each([
    ['with no outer pipes', 'a|b\n-|-\n1|2\n', 'a|b\n-|-\n1|2 and a long run\n'],
    [
      'lined up inside',
      'a   | b\n--- | -\n1   | 2\n',
      'a   | b\n--- | -\n1   | 2 and a long run\n',
    ],
  ])('leaves a table %s as it is, however a cell grows', (_name, source, expected) => {
    const made = edit(source, (state) =>
      state.tr.insertText(' and a long run', state.doc.content.size - 3),
    );
    expect(made).toBe(expected);
    reads(made);
  });

  it.each([
    ['1', '|a|b\n-|-\n||2\n'],
    ['2', 'a|b|\n-|-\n1||\n'],
  ])('gives a table the pipe an emptied cell at a row’s end needs: %s', (cell, expected) => {
    const made = edit('a|b\n-|-\n1|2\n', (state) => {
      const at = find(state.doc, cell);
      return state.tr.delete(at, at + 1);
    });
    expect(made).toBe(expected);
    reads(made);
  });

  it('adds a row to a table with no outer pipes without giving it any', () => {
    const made = edit('a|b\n-|-\n1|2\n', (state) => {
      const row = state.schema.nodes.table_row?.create(null, [
        state.schema.node('table_cell', null, state.schema.text('3')),
        state.schema.node('table_cell', null, state.schema.text('4')),
      ]);
      return state.tr.insert(state.doc.content.size - 1, row as PMNode);
    });
    expect(made).toBe('a|b\n-|-\n1|2\n3 | 4\n');
    reads(made);
  });
});

describe('what a person makes', () => {
  const write = (...blocks: PMNode[]) => serializeMarkdown(schema.node('doc', null, blocks));
  const p = (...content: (PMNode | string)[]) =>
    schema.node(
      'paragraph',
      null,
      content.map((c) => (typeof c === 'string' ? schema.text(c) : c)),
    );
  const marked = (text: string, ...marks: string[]) =>
    schema.text(
      text,
      marks.map((name) => schema.mark(name)),
    );
  const item = (checked: boolean | null, ...blocks: PMNode[]) =>
    schema.node('list_item', { checked }, blocks);

  it('is written one usual way', () => {
    const cell = (type: string, text: string, align: string | null = null) =>
      schema.node(type, { align }, text ? [schema.text(text)] : []);
    expect(
      write(
        schema.node('heading', { level: 2 }, schema.text('A heading')),
        p(
          marked('em', 'em'),
          ' ',
          marked('strong', 'strong'),
          ' ',
          marked('gone', 'strike'),
          ' ',
          marked('code', 'code'),
        ),
        p(schema.text('link', [schema.mark('link', { href: 'a b.md', title: 'T' })])),
        schema.node('bullet_list', null, [item(null, p('one')), item(true, p('two'))]),
        schema.node('ordered_list', null, [item(null, p('one')), item(null, p('two'))]),
        schema.node('blockquote', null, [p('said'), p('again')]),
        schema.node('code_block', { info: 'ts' }, schema.text('let a = "```";\n\nb')),
        schema.node('horizontal_rule'),
        p(
          schema.node('image', { src: 'a.png', alt: 'A' }),
          ' end',
          schema.node('hard_break'),
          'next',
        ),
        schema.node('table', null, [
          schema.node('table_row', null, [
            cell('table_header', 'a'),
            cell('table_header', 'b', 'right'),
          ]),
          schema.node('table_row', null, [cell('table_cell', '1|2'), cell('table_cell', '')]),
        ]),
      ),
    ).toBe(
      [
        '## A heading',
        '*em* **strong** ~~gone~~ `code`',
        '[link](<a b.md> "T")',
        '- one\n- [x] two',
        '1. one\n2. two',
        '> said\n>\n> again',
        '```ts\nlet a = "```";\n\nb\n```',
        '---',
        '![A](a.png) end\\\nnext',
        '| a    | b |\n| ----- | --: |\n| 1\\|2 |  |',
      ]
        .join('\n\n')
        .replace('| a    | b |\n| ----- | --: |', '| a | b |\n| --- | --: |') + '\n',
    );
  });

  const TYPED = [
    '*not emphasis*',
    '**nor** this',
    '_nor_ this',
    '# not a heading',
    '1. not a list',
    '- not a list',
    '+ not either',
    '> not a quote',
    '[not](a link)',
    '![not](an image)',
    '<not>html</not>',
    '&amp; as typed',
    '`not code`',
    '~~not gone~~',
    '| not | a | table |',
    '[^1] no footnote',
    '[x] no box',
    '---',
    '===',
    '```',
    'a \\ backslash \\*',
    'ends with two spaces',
  ];

  it.each(TYPED)('reads back as typed: %s', (typed) => {
    const doc = schema.node('doc', null, [p(typed)]);
    const read = parseMarkdown(serializeMarkdown(doc)).doc;
    expect(meaning(read)).toEqual(meaning(doc));
  });

  it.each(TYPED)('and in a list, a quote and a table: %s', (typed) => {
    const doc = schema.node('doc', null, [
      schema.node('bullet_list', null, [item(null, p(typed))]),
      schema.node('blockquote', null, [p('first', schema.node('hard_break'), typed)]),
      schema.node('table', null, [
        schema.node('table_row', null, [schema.node('table_header', null, [schema.text(typed)])]),
        schema.node('table_row', null, [schema.node('table_cell', null, [schema.text(typed)])]),
      ]),
    ]);
    const read = parseMarkdown(serializeMarkdown(doc)).doc;
    expect(meaning(read)).toEqual(meaning(doc));
  });

  it('leaves what needs no escape as it was typed', () => {
    expect(
      write(
        p('snake_case, 2 * 3, a-b, #1, (see) [sic] https://example.org/a_b and me@example.org.'),
      ),
    ).toBe('snake_case, 2 * 3, a-b, #1, (see) [sic] https://example.org/a_b and me@example.org.\n');
  });

  it('writes no space a person left at the end of a line, and nothing for an empty one', () => {
    expect(write(p('a '), p(), p(' b'), p(schema.node('hard_break')))).toBe('a\n\nb\n');
  });

  it('moves a mark’s space outside it', () => {
    expect(write(p('a', marked(' b ', 'strong'), 'c'))).toBe('a **b** c\n');
  });

  it('keeps a quoted list tight when another kind of list is made after it', () => {
    const doc = schema.node('doc', null, [
      schema.node('blockquote', null, [
        schema.node('bullet_list', null, [item(null, p('a')), item(null, p('b'))]),
        schema.node('ordered_list', null, [item(null, p('c'))]),
      ]),
    ]);
    const text = serializeMarkdown(doc);
    expect(text).toBe('> - a\n> - b\n> 1. c\n');
    expect(meaning(parseMarkdown(text).doc)).toEqual(meaning(doc));
  });

  it.each([
    [
      'code in bold after a letter',
      [p('a', schema.text('b', [schema.mark('strong'), schema.mark('code')]))],
    ],
    [
      'code in italic before a letter',
      [p(schema.text('b', [schema.mark('em'), schema.mark('code')]), 'c')],
    ],
    [
      'bold that ends in code, before a letter',
      [
        p(
          marked('x', 'strong'),
          schema.text('y', [schema.mark('strong'), schema.mark('code')]),
          'z',
        ),
      ],
    ],
    [
      'bold that begins in code, between letters',
      [
        p(
          'a',
          schema.text('x', [schema.mark('strong'), schema.mark('code')]),
          marked('y', 'strong'),
          'z',
        ),
      ],
    ],
  ])('writes %s so that it reads back as it was made', (_name, blocks) => {
    const doc = schema.node('doc', null, blocks);
    const text = serializeMarkdown(doc);
    expect(meaning(parseMarkdown(text).doc)).toEqual(meaning(doc));
    expect(openMarkdown(text).issues).toEqual([]);
  });

  it.each([
    ['typed', '&#x1; and &#x2; **and** `&#x1;`'],
    ['typed against bold code', '&#x2;'],
  ])('keeps what looks like its own marks as text, %s', (_name, typed) => {
    const doc = schema.node('doc', null, [
      p(typed, schema.text('b', [schema.mark('strong'), schema.mark('code')]), typed),
    ]);
    const text = serializeMarkdown(doc);
    expect(meaning(parseMarkdown(text).doc)).toEqual(meaning(doc));
  });

  it('keeps a source’s own references through a change beside them', () => {
    const source = 'a &#x1; b &#x2; c\n';
    const opened = openMarkdown(source);
    expect(opened.editable).toBe(true);
    expect(writeMarkdown(opened.doc, opened.format)).toBe(source);
    const state = EditorState.create({ doc: opened.doc });
    const made = writeMarkdown(
      state.tr.insert(state.doc.content.size - 1, marked('d.', 'em')).doc,
      opened.format,
    );
    expect(made).toContain('a &#x1; b &#x2; c');
    expect(meaning(parseMarkdown(made).doc)).toEqual(
      meaning(state.tr.insert(state.doc.content.size - 1, marked('d.', 'em')).doc),
    );
  });

  it('closes a fence left open where something follows the list it is in', () => {
    const fence = schema.node('code_block', { fence: '```', open: true }, schema.text('code'));
    const doc = schema.node('doc', null, [
      schema.node('bullet_list', null, [item(null, fence)]),
      schema.node('blockquote', null, [p('after')]),
    ]);
    const text = serializeMarkdown(doc);
    expect(text).toBe('- ```\n  code\n  ```\n\n> after\n');
    expect(meaning(parseMarkdown(text).doc)).toEqual(meaning(doc));
  });

  it('keeps two lists of a kind apart', () => {
    const list = () => schema.node('bullet_list', null, [item(null, p('a'))]);
    expect(write(list(), list(), list())).toBe('- a\n\n* a\n\n- a\n');
  });
});

describe('any changes, one after another', () => {
  const next = (() => {
    let seed = 5;
    return (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
  })();
  const pick = <T>(items: readonly T[]) => items[next(items.length)] as T;
  const typed = [
    'x',
    ' ',
    'word ',
    '*',
    '**',
    '_',
    '`',
    '#',
    '- ',
    '1. ',
    '> ',
    '[',
    ']',
    '(',
    ')',
    '<',
    '>',
    '!',
    '|',
    '\\',
    '&',
    '~~',
    '=',
    '.',
    ':',
    '```',
    '---',
    'http://a.example',
    'www.example.com',
    '[^1]',
    '[x] ',
    '"',
  ];
  const inText =
    (make: () => PMNode): Command =>
    (state, dispatch) => {
      const { parent } = state.selection.$from;
      if (!parent.inlineContent || parent.type.spec.code) return false;
      dispatch?.(state.tr.replaceSelectionWith(make()));
      return true;
    };
  const commands: (() => Command)[] = [
    () => (state, dispatch) => {
      dispatch?.(state.tr.insertText(pick(typed) + pick(typed)));
      return true;
    },
    () => chainCommands(joinBackward, joinForward),
    () => chainCommands(splitListItem(schema.nodes.list_item), splitBlock),
    () => toggleMark(schema.marks[pick(['strong', 'em', 'strike', 'code'] as const)]),
    () =>
      toggleMark(schema.marks.link, { href: pick(['https://example.org', './a b.md', 'x(y)']) }),
    () => setBlockType(schema.nodes.heading, { level: 1 + next(6) }),
    () => setBlockType(schema.nodes.paragraph),
    () => setBlockType(schema.nodes.code_block),
    () => wrapIn(schema.nodes.blockquote),
    () => wrapInList(schema.nodes[pick(['bullet_list', 'ordered_list'] as const)]),
    () => chainCommands(liftListItem(schema.nodes.list_item), lift),
    () => sinkListItem(schema.nodes.list_item),
    () => inText(() => schema.node('hard_break')),
    () => inText(() => schema.node('image', { src: 'a b.png', alt: 'a ] b' })),
    () => inText(() => schema.node('horizontal_rule')),
    () => pick([addRowAfter, addColumnAfter, deleteRow, deleteColumn]),
  ];
  const source = UNUSUAL.replace(/\r\n/g, '\n');

  it('read back as what was made, and nearly always open again as they are', () => {
    let made = 0;
    let reopened = 0;
    for (let round = 0; round < 150; round++) {
      let state = EditorState.create({ doc: parseMarkdown(source).doc });
      const log: number[] = [];
      for (let step = 0; step < 1 + next(4); step++) {
        const size = state.doc.content.size;
        const from = next(size);
        const to = next(3) === 0 ? Math.min(size, from + next(20)) : from;
        state = state.apply(
          state.tr.setSelection(
            TextSelection.between(state.doc.resolve(from), state.doc.resolve(to)),
          ),
        );
        const which = next(commands.length);
        try {
          if ((commands[which] as () => Command)()(state, (tr) => (state = state.apply(tr)))) {
            log.push(which, from, to);
          }
        } catch {
          // A command that does not fit the place picked throws: nothing was changed.
        }
      }
      try {
        state.doc.check();
      } catch {
        continue;
      }
      made++;
      const text = serializeMarkdown(state.doc);
      expect(meaning(parseMarkdown(text).doc), `${round}: ${log.join()}`).toEqual(
        meaning(state.doc),
      );
      if (openMarkdown(text).editable) reopened++;
    }
    expect(made).toBeGreaterThan(120);
    expect(reopened / made).toBeGreaterThan(0.95);
  }, 30_000);
});
