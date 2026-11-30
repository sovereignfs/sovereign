import { describe, expect, it } from 'vitest';
import {
  checkMarkdownRoundTrip,
  describeMarkdownIssue,
  openMarkdown,
  writeMarkdown,
} from '../check';
import { isSafeAddress } from '../schema';

describe('a text that cannot be read', () => {
  it('is refused, and shown as it is, without failing the page', () => {
    // Quotes in quotes, deeper than reading them can go.
    const text = `${'>'.repeat(6000)} x\n`;
    expect(checkMarkdownRoundTrip(text)).toEqual({
      editable: false,
      issues: [{ reason: 'unsupported', line: 1 }],
    });
    expect(openMarkdown(text).doc.textContent).toBe(text);
  });
});

/** Ways of writing things that real files have, each to be given back byte for byte. */
const AS_WRITTEN: [string, string][] = [
  ['spaces after an underline', 'Title\n=====  \n\nSub\n---\t\n\nmore\n'],
  ['spaces after an underline at the end', 'Title\n=====  '],
  ['spaces after a rule', '***  \n\nmore\n\n- - -\t\n'],
  ['spaces after a table of one row', '| a |\n| - |  \n'],
  ['spaces after a table of one row, then more', '| a |\n| - |  \n\nmore\n'],
  ['spaces after a table’s rows', '| a |  \n| - |  \n| b |  \n'],
  ['spaces after other blocks', '# a  \n\n- b  \n\n> c  \n\n```\nd\n```  \n\n    e  \n\nf  \n'],
  [
    'inline marks',
    'Some *em* and _em_, **strong** and __strong__, ~~gone~~, ~one~, `code`, ``co`de``.\n',
  ],
  ['nested marks', '***both***, **a *b*** c, *a **c** d* e and _**f**_\n'],
  ['headings', 'Title\n=====\n\nSub\n---\n\n## Closed ##\n#\n\n###  Spaced  \n'],
  ['bullets', '- a\n- b\n\n* c\n\n+ d\n'],
  ['a loose list', '- a\n\n- b\n\n  more\n'],
  ['numbers', '1. a\n2. b\n\n10) ten\n11) eleven\n\n5. five\n5. again\n'],
  ['tasks', '- [ ] todo\n- [x] done\n- [X] DONE\n'],
  ['nesting four in', '- outer\n    - inner\n- next\n'],
  ['a list set in', '  - set in\n  - again\n'],
  ['empty items', '- \n-\n- c\n'],
  ['a quote', '> quote\n> more\n>\n> next\n'],
  ['a bare quote', '>bare\n>lines\n'],
  ['nested quotes', '>> deep\n>> still\n'],
  ['blocks in a quote', '> - list\n> - two\n>\n> ```js\n> code\n> ```\n'],
  ['fences', '```js title="x" {1,3}\nconst a = 1;\n```\n\n~~~~\n``` inside\n~~~~\n'],
  ['a fence set in', '  ```\n  code\n  ```\n'],
  ['indented code', '    indented\n    code\n\nafter\n'],
  ['a fence left open', 'a\n\n```\nunclosed\n\n\n'],
  ['rules', '***\n\n___\n\n- - -\n'],
  [
    'links',
    '[link](https://example.org "Title") and [other](<has space> \'q\') <https://auto.example> www.example.com me@example.org\n',
  ],
  ['images', '![alt \\] text](./a%20b.png "t") ![](x.png) [![badge](b.svg)](c)\n'],
  ['line breaks', 'one\\\ntwo  \nthree\nfour\n   five\n'],
  ['a table', '| a | b |\n| - | - |\n| 1 | 2 |\n'],
  [
    'a lined-up table',
    '| left | right | mid |\n| :--- | ----: | :-: |\n| a    |     b |  c  |\n| dd \\| e |   f |     |\n',
  ],
  ['a table without edges', 'a|b\n-|-\n1|2\n'],
  [
    'escapes and references',
    'snake_case 2*3*4 \\*literal\\* a\\.b &amp; &copy; &#x41; AT&T < > # no heading\n',
  ],
  ['not lists', '1\\. one\n\n\\- two\n\n\\# three\n'],
  ['spacing', 'a  b   c\ttab\n\n\n\nfar below\n'],
  ['no empty line', '## H\ntext\n- and a list\n> a quote\n'],
  ['empty lines round it', '\n\nmiddle\n\n\n'],
  ['no final line break', 'end'],
  ['nothing', ''],
  ['one line break', '\n'],
  ['other scripts', '漢字 *強調* العربية **غليظ** 👩‍👩‍👧\n'],
];

/** Texts the rich view may not edit, and why. */
const REFUSED: [string, string, string, number][] = [
  ['raw HTML', 'a\n\n<div>b</div>\n', 'html', 3],
  ['HTML within a line', 'a <br> b\n', 'html', 1],
  ['an HTML comment', '<!-- more -->\n', 'html', 1],
  ['a footnote', 'a[^1]\n\n[^1]: b\n', 'footnote', 1],
  ['a reference link', '[a][b]\n\n[b]: https://example.org\n', 'reference', 1],
  ['mixed line breaks', 'a\r\nb\nc\r\n', 'line-endings', 2],
  ['a lazy line in a quote', '> a\nb\n', 'formatting', 2],
  ['numbers out of order', '1. a\n7. b\n', 'formatting', 2],
  ['a ragged table', '| a | b |\n| - | - |\n| 1 |\n', 'unsupported', 1],
  ['a character the serialiser keeps', 'a\u0001b\n', 'unsupported', 1],
];

describe('the round-trip check', () => {
  it.each(AS_WRITTEN)('holds %s, and writes it back byte for byte', (_name, source) => {
    const opened = openMarkdown(source);
    expect(opened.issues).toEqual([]);
    expect(writeMarkdown(opened.doc, opened.format)).toBe(source);
  });

  it.each(AS_WRITTEN)('holds %s with CRLF line breaks and a byte order mark', (_name, source) => {
    const text = `\uFEFF${source.replace(/\n/g, '\r\n')}`;
    const opened = openMarkdown(text);
    expect(opened.issues).toEqual([]);
    expect(writeMarkdown(opened.doc, opened.format)).toBe(text);
  });

  it('keeps lone carriage returns', () => {
    const opened = openMarkdown('# a\r\rb\r');
    expect(opened.editable).toBe(true);
    expect(writeMarkdown(opened.doc, opened.format)).toBe('# a\r\rb\r');
  });

  it.each(REFUSED)('refuses %s, and names the line', (_name, source, reason, line) => {
    const result = checkMarkdownRoundTrip(source);
    expect(result.editable).toBe(false);
    expect(result.issues[0]).toMatchObject({ reason, line });
  });

  it('says what would be rewritten, and what to', () => {
    expect(checkMarkdownRoundTrip('> a\nb\n').issues).toEqual([
      { reason: 'formatting', line: 2, found: 'b', written: '> b' },
    ]);
  });

  it('lists the reasons in the order of the text, each place once, twenty at most', () => {
    const text = `[a]: x\n\n${'<b>a</b>\n\n'.repeat(30)}`;
    const { issues } = checkMarkdownRoundTrip(text);
    expect(issues).toHaveLength(20);
    expect(issues.map((issue) => issue.line)).toEqual(
      [...issues.map((issue) => issue.line)].sort((a, b) => a - b),
    );
    expect(new Set(issues.map((issue) => `${issue.reason}${issue.line}`)).size).toBe(20);
  });

  it('puts a reason in words', () => {
    expect(describeMarkdownIssue({ reason: 'html', line: 4 })).toBe('Line 4: Raw HTML.');
    expect(describeMarkdownIssue({ reason: 'formatting', line: 2 })).toBe(
      'Line 2: Formatting that would be rewritten.',
    );
  });

  it('reads a long text quickly', () => {
    const block = '## Part\n\nSome *text* with a [link](x) and `code`.\n\n- one\n- two\n\n';
    const text = block.repeat(400);
    const started = performance.now();
    expect(checkMarkdownRoundTrip(text).editable).toBe(true);
    expect(performance.now() - started).toBeLessThan(4000);
  });
});

describe('an address', () => {
  it('may be put in a page when it is relative, or of a scheme that runs nothing', () => {
    for (const address of [
      'a.png',
      '../a',
      '/a',
      '#b',
      '?c',
      'http://a',
      'HTTPS://a',
      'mailto:a@b',
      'tel:1',
    ]) {
      expect(isSafeAddress(address), address).toBe(true);
    }
    for (const address of [
      'javascript:alert(1)',
      ' javascript:alert(1)',
      'JaVaScRiPt:x',
      'java\tscript:x',
      'java\nscript:x',
      '\u0001javascript:x',
      'data:text/html,x',
      'vbscript:x',
      'file:///etc/passwd',
    ]) {
      expect(isSafeAddress(address), JSON.stringify(address)).toBe(false);
    }
  });
});
