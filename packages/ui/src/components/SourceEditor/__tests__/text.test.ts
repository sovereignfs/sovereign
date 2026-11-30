import { describe, expect, it } from 'vitest';
import { diffSequences } from '../../../text/diff';
import { fromEditorValue, toEditorValue } from '../../../text/editorValue';
import { createHighlighter } from '../../../text/highlight';
import { dominantEnding, joinLines, splitLines } from '../../../text/lines';
import { continueBlock, indentLines, type TextEdit } from '../editing';

/** A repeatable source of numbers, so that a failing case can be run again. */
function random(seed: number) {
  return (below: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * below);
  };
}

/** The longest run of items both have, the slow certain way. */
function common(a: readonly string[], b: readonly string[]): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (const item of a) {
    const next = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      next[j] = item === b[j - 1] ? (row[j - 1] ?? 0) + 1 : Math.max(row[j] ?? 0, next[j - 1] ?? 0);
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

describe('comparing two sequences', () => {
  it('covers both wholly, and keeps as much as can be kept', () => {
    const next = random(7);
    for (let round = 0; round < 3000; round++) {
      const letters = 'abcd'.slice(0, 1 + next(4));
      const make = () =>
        Array.from({ length: next(14) }, () => letters[next(letters.length)] ?? '');
      const a = make();
      const b = make();
      const runs = diffSequences(a, b);
      let x = 0;
      let y = 0;
      let kept = 0;
      let before: boolean | undefined;
      const rebuilt: string[] = [];
      for (const run of runs) {
        expect([run.aStart, run.bStart]).toEqual([x, y]);
        expect(run.equal).not.toBe(before);
        before = run.equal;
        if (run.equal) {
          expect(a.slice(run.aStart, run.aEnd)).toEqual(b.slice(run.bStart, run.bEnd));
          kept += run.aEnd - run.aStart;
        }
        rebuilt.push(...b.slice(run.bStart, run.bEnd));
        x = run.aEnd;
        y = run.bEnd;
      }
      expect([x, y]).toEqual([a.length, b.length]);
      expect(rebuilt).toEqual(b);
      expect(kept, `${a.join('')} → ${b.join('')}`).toBe(common(a, b));
    }
  });

  it('says one stretch was replaced when finding the edits would take too long', () => {
    const a = ['same', 'a', 'b', 'c', 'd', 'end'];
    const b = ['same', 'w', 'x', 'y', 'z', 'end'];
    expect(diffSequences(a, b, { maxEdits: 2 })).toEqual([
      { equal: true, aStart: 0, aEnd: 1, bStart: 0, bEnd: 1 },
      { equal: false, aStart: 1, aEnd: 5, bStart: 1, bEnd: 5 },
      { equal: true, aStart: 5, aEnd: 6, bStart: 5, bEnd: 6 },
    ]);
  });

  it('reads two long texts with one change quickly', () => {
    const a = Array.from({ length: 50_000 }, (_, i) => `line ${i}`);
    const b = [...a];
    b[25_000] = 'changed';
    expect(diffSequences(a, b)).toHaveLength(3);
  });
});

describe('the lines of a text', () => {
  it('keeps each line with its own break', () => {
    expect(splitLines('a\r\nb\rc\nd')).toEqual([
      { text: 'a', ending: '\r\n' },
      { text: 'b', ending: '\r' },
      { text: 'c', ending: '\n' },
      { text: 'd', ending: '' },
    ]);
    expect(splitLines('')).toEqual([]);
    expect(joinLines(splitLines('\n\r\n\r\r'))).toBe('\n\r\n\r\r');
  });

  it('names the break a text uses most', () => {
    expect(dominantEnding(splitLines('a\r\nb\r\nc\n'))).toBe('\r\n');
    expect(dominantEnding(splitLines('a\rb\r'))).toBe('\r');
    expect(dominantEnding(splitLines('a'))).toBe('\n');
  });
});

describe('what a field shows, and the text made of it', () => {
  const texts = [
    '',
    'one',
    'one\ntwo\n',
    'one\r\ntwo\r\n',
    'one\rtwo',
    '\uFEFFone\r\ntwo\r\n',
    'lf\ncrlf\r\ncr\rnone',
    '\r\n\r\n\n\n',
    'a\r\n\r\nb\n\nc\r',
    'trailing  \t\r\n  \n',
  ];

  it('shows no byte order mark and no carriage return', () => {
    expect(toEditorValue('\uFEFFa\r\nb\rc')).toBe('a\nb\nc');
  });

  it('gives the text back unchanged when nothing was typed', () => {
    for (const text of texts) {
      expect(fromEditorValue(text, toEditorValue(text)), JSON.stringify(text)).toBe(text);
    }
  });

  it('keeps every other line’s bytes when one line is changed', () => {
    const text = '\uFEFFfirst\r\nsecond\nthird\rfourth';
    expect(fromEditorValue(text, 'first\nsecond!\nthird\nfourth')).toBe(
      '\uFEFFfirst\r\nsecond!\nthird\rfourth',
    );
    expect(fromEditorValue(text, 'first!\nsecond\nthird\nfourth!')).toBe(
      '\uFEFFfirst!\r\nsecond\nthird\rfourth!',
    );
  });

  it('gives a new line the usual break, and a split line’s second half the line’s own', () => {
    const crlf = 'a\r\nb\r\n';
    expect(fromEditorValue(crlf, 'a\nnew\nb\n')).toBe('a\r\nnew\r\nb\r\n');
    expect(fromEditorValue('x\ny\nab\r\nz\n', 'x\ny\na\nb\nz\n')).toBe('x\ny\na\nb\r\nz\n');
    expect(fromEditorValue('a', 'a\nb')).toBe('a\nb');
    expect(fromEditorValue('a\r\nb', 'a\nb\n')).toBe('a\r\nb\r\n');
  });

  it('keeps the missing final break missing', () => {
    expect(fromEditorValue('a\r\nb', 'a\nbc')).toBe('a\r\nbc');
  });

  it('always shows again what was typed, and keeps the untouched lines, whatever the breaks', () => {
    const next = random(11);
    const breaks = ['\n', '\r\n', '\r'];
    for (let round = 0; round < 4000; round++) {
      let text = next(3) === 0 ? '\uFEFF' : '';
      const count = next(7);
      for (let i = 0; i < count; i++) {
        text += ['', 'a', 'b', `line ${i}`][next(4)];
        if (i < count - 1 || next(2)) text += breaks[next(3)];
      }
      let shown = toEditorValue(text);
      const at = next(shown.length + 1);
      const cut = next(4);
      const put = ['', 'x', '\n', 'x\ny\n', '\n\n'][next(5)] ?? '';
      shown = shown.slice(0, at) + put + shown.slice(at + cut);
      const made = fromEditorValue(text, shown);
      const context = JSON.stringify({ text, shown, made });
      expect(toEditorValue(made), context).toBe(shown);
      // Lines before the first change keep their bytes.
      const old = splitLines(text.replace('\uFEFF', ''));
      const now = splitLines(made.replace('\uFEFF', ''));
      for (let i = 0; i < old.length; i++) {
        const line = old[i];
        const other = now[i];
        if (!line || !other || other.text !== line.text) break;
        if (line.ending !== '' && other.ending !== '' && line.text !== '') {
          const nextLine = old[i + 1];
          const nextNow = now[i + 1];
          if (nextLine?.text !== nextNow?.text) break;
          expect(other.ending, context).toBe(line.ending);
        }
      }
      expect(made.startsWith('\uFEFF'), context).toBe(text.startsWith('\uFEFF'));
    }
  });

  it('gives back the first bytes when a change is undone', () => {
    const text = 'a\r\nb\nc\rd\n';
    const without = fromEditorValue(text, 'a\nc\nd\n');
    expect(without).toBe('a\r\nc\rd\n');
    // Compared with the text as first given, as the editor does, the line comes back as it was.
    expect(fromEditorValue(text, 'a\nb\nc\nd\n')).toBe(text);
  });
});

describe('colouring', () => {
  const join = (text: string, language: 'markdown' | 'mdx' | 'text' = 'markdown') =>
    createHighlighter(language).highlight(text);
  const kinds = (text: string, language: 'markdown' | 'mdx' = 'markdown') =>
    join(text, language).map((tokens) =>
      tokens.filter((token) => token.kind).map((token) => [token.kind, token.text]),
    );

  it('puts every character of every line in exactly one token', () => {
    const next = random(3);
    const pieces = [
      ...'`*_~[]()<>!\\{}#-+=|:"\' \t/.^$hx0',
      'http://',
      '```',
      '<!--',
      '-->',
      '---',
      'import ',
      '<Tag ',
      '</Tag>',
      '{/*',
      '*/}',
      'é',
      '漢',
      '👩‍👩‍👧',
    ];
    for (let round = 0; round < 6000; round++) {
      const text = Array.from({ length: next(60) }, () =>
        next(6) === 0 ? '\n' : pieces[next(pieces.length)],
      ).join('');
      for (const language of ['markdown', 'mdx', 'text'] as const) {
        const lines = join(text, language).map((tokens) =>
          tokens.map((token) => token.text).join(''),
        );
        expect(lines, JSON.stringify({ language, text })).toEqual(text.split('\n'));
      }
    }
  });

  it('names headings, markers, code and links', () => {
    expect(kinds('## Title ##')).toEqual([
      [
        ['marker', '##'],
        ['heading', 'Title'],
        ['marker', '##'],
      ],
    ]);
    expect(kinds('- [x] a `b` [c](d "e")')[0]).toEqual([
      ['marker', '-'],
      ['marker', '[x]'],
      ['marker', '`'],
      ['code', 'b'],
      ['marker', '`'],
      ['marker', '['],
      ['link', 'c'],
      ['marker', ']('],
      ['url', 'd'],
      ['string', ' "e"'],
      ['marker', ')'],
    ]);
  });

  it('keeps a fence open until it is closed', () => {
    expect(kinds('```ts\n# not a heading\n```\n# heading')).toEqual([
      [
        ['marker', '```'],
        ['keyword', 'ts'],
      ],
      [['code', '# not a heading']],
      [['marker', '```']],
      [
        ['marker', '#'],
        ['heading', 'heading'],
      ],
    ]);
  });

  it('reads frontmatter only at the start', () => {
    expect(kinds('---\ntitle: A\n---\ntitle: B')).toEqual([
      [['marker', '---']],
      [
        ['keyword', 'title'],
        ['marker', ':'],
      ],
      [['marker', '---']],
      [],
    ]);
    // Further down, three dashes are a rule or a heading's underline.
    expect(kinds('a\n\n---\ntitle: B')).toEqual([[], [], [['marker', '---']], []]);
  });

  it('knows a comment that spans lines, and a bare address', () => {
    expect(kinds('a <!-- b\nc --> see https://example.org/x.')).toEqual([
      [['comment', '<!-- b']],
      [
        ['comment', 'c -->'],
        ['url', 'https://example.org/x'],
      ],
    ]);
  });

  it('colours MDX’s imports, tags and expressions, and not Markdown’s', () => {
    const text = 'import X from \'./x\'\n\n<X open title="a">\n{value + 1}\n</X>';
    expect(kinds(text, 'mdx')[0]).toEqual([
      ['keyword', 'import'],
      ['keyword', 'from'],
      ['string', "'./x'"],
    ]);
    expect(kinds(text, 'mdx')[2]).toEqual([
      ['tag', '<X'],
      ['keyword', 'open'],
      ['keyword', 'title'],
      ['marker', '='],
      ['string', '"a"'],
      ['tag', '>'],
    ]);
    expect(kinds(text, 'mdx')[3]).toEqual([
      ['marker', '{'],
      ['code', 'value + 1'],
      ['marker', '}'],
    ]);
    expect(kinds(text, 'markdown')[0]).toEqual([]);
    expect(kinds(text, 'markdown')[3]).toEqual([]);
  });

  it('carries a tag and an expression over lines', () => {
    expect(kinds('<Card\n  items={[\n  1]}\n/>\ntext', 'mdx')).toEqual([
      [['tag', '<Card']],
      [
        ['keyword', 'items'],
        ['marker', '={'],
        ['code', '['],
      ],
      [
        ['code', '  1]'],
        ['marker', '}'],
      ],
      [['tag', '/>']],
      [],
    ]);
  });

  it('gives an unchanged line the same tokens, so only changed lines are drawn again', () => {
    const highlighter = createHighlighter('markdown');
    const first = highlighter.highlight('# a\nb\nc');
    const second = highlighter.highlight('# a\nB\nc');
    expect(second[0]).toBe(first[0]);
    expect(second[2]).toBe(first[2]);
    expect(second[1]).not.toBe(first[1]);
  });

  it('colours a hostile line in time that grows with its length', () => {
    const lines = [
      '['.repeat(40_000),
      '`'.repeat(40_000),
      Array.from({ length: 300 }, (_, i) => '`'.repeat(i + 1)).join('a'),
      `${' '.repeat(40_000)}x`,
      '<a'.repeat(20_000),
      '<a@'.repeat(15_000),
      'http://a'.repeat(5_000),
      `# ${' #'.repeat(20_000)}x`,
      `${'> '.repeat(20_000)}x`,
      '|'.repeat(40_000),
      ': '.repeat(20_000),
      '*'.repeat(40_000),
    ];
    const started = performance.now();
    for (const line of lines) {
      for (const language of ['markdown', 'mdx'] as const) join(line, language);
      join(`---\n${line}`);
    }
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

describe('the keys that edit', () => {
  const apply = (text: string, edit: TextEdit | undefined) =>
    edit ? text.slice(0, edit.from) + edit.insert + text.slice(edit.to) : undefined;
  const enter = (marked: string) => {
    // The first `|` marks the caret; any other is the text's own.
    const at = marked.indexOf('|');
    const text = marked.slice(0, at) + marked.slice(at + 1);
    const edit = continueBlock(text, at, at);
    const made = apply(text, edit);
    return edit && made !== undefined
      ? `${made.slice(0, edit.selectionStart)}|${made.slice(edit.selectionStart)}`
      : undefined;
  };

  it('goes on with a list, a numbered one, a task and a quote', () => {
    expect(enter('- one|')).toBe('- one\n- |');
    expect(enter('  * one|')).toBe('  * one\n  * |');
    expect(enter('9. nine|')).toBe('9. nine\n10. |');
    expect(enter('1) one| two')).toBe('1) one\n2) | two');
    expect(enter('- [x] done|')).toBe('- [x] done\n- [ ] |');
    expect(enter('> said|')).toBe('> said\n> |');
    expect(enter('> - in a quote|')).toBe('> - in a quote\n> - |');
  });

  it('ends an empty item', () => {
    expect(enter('- one\n- |')).toBe('- one\n|');
    expect(enter('- [ ] |')).toBe('|');
    expect(enter('> - |')).toBe('> |');
    expect(enter('> |')).toBe('|');
  });

  it('leaves Enter alone elsewhere', () => {
    expect(enter('plain|')).toBeUndefined();
    expect(enter('|- one')).toBeUndefined();
    expect(enter('-|not a list')).toBeUndefined();
    expect(continueBlock('- one', 2, 5)).toBeUndefined();
  });

  it('indents and outdents the lines a selection touches', () => {
    const text = 'a\nb\n\nc';
    const indent = indentLines(text, 0, 5, false);
    expect(apply(text, indent)).toBe('  a\n  b\n\nc');
    expect(indent).toMatchObject({ selectionStart: 2, selectionEnd: 9 });
    const back = indentLines('  a\n\tb\n c', 0, 10, true);
    expect(apply('  a\n\tb\n c', back)).toBe('a\nb\nc');
    expect(apply('x', indentLines('x', 1, 1, false))).toBe('  x');
    expect(indentLines('x', 0, 1, true)).toBeUndefined();
    expect(apply('', indentLines('', 0, 0, false))).toBe('  ');
  });
});
