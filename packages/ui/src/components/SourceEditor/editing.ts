/**
 * What `SourceEditor`'s keys do to its text: indenting lines, and going on with a list or a quote on Enter. Each gives one
 * replacement for the editor to type in, or nothing. Pure.
 */

export interface TextEdit {
  /** The stretch replaced, and what replaces it. */
  readonly from: number;
  readonly to: number;
  readonly insert: string;
  /** The selection afterwards. */
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

const INDENT = '  ';

const lineStartAt = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;
const lineEndAt = (text: string, at: number) => {
  const end = text.indexOf('\n', at);
  return end === -1 ? text.length : end;
};

/** Indents the lines the selection touches by two spaces, or takes up to two spaces (or a tab) away. */
export function indentLines(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  outdent: boolean,
): TextEdit | undefined {
  const from = lineStartAt(text, selectionStart);
  // A selection that ends at the start of a line does not take that line.
  const last =
    selectionEnd > selectionStart && text[selectionEnd - 1] === '\n'
      ? selectionEnd - 1
      : selectionEnd;
  const to = lineEndAt(text, last);
  const lines = text.slice(from, to).split('\n');
  let first = 0;
  let total = 0;
  const changed = lines.map((line, index) => {
    let next: string;
    if (outdent) {
      const removed = line.startsWith('\t') ? 1 : line.startsWith('  ') ? 2 : +line.startsWith(' ');
      next = line.slice(removed);
    } else {
      // An empty line stays empty, unless it is the only one.
      next = line === '' && lines.length > 1 ? line : INDENT + line;
    }
    if (index === 0) first = next.length - line.length;
    total += next.length - line.length;
    return next;
  });
  const insert = changed.join('\n');
  if (insert === text.slice(from, to)) return undefined;
  const start = Math.max(from, selectionStart + first);
  return {
    from,
    to,
    insert,
    selectionStart: start,
    selectionEnd: Math.max(start, selectionEnd + total),
  };
}

// Each part is told apart by its first character, so a long run of spaces is read once.
const QUOTE = /^(?:[ \t]*>)+[ \t]?/;
const ITEM = /^([ \t]*)(?:([-*+])|(\d{1,9})([.)]))([ \t]+)(\[[ xX]\](?:[ \t]+|$))?/;

/** What Enter does at a caret in a list or a quote: the next item or quoted line, or the end of an empty one. */
export function continueBlock(
  text: string,
  selectionStart: number,
  selectionEnd: number,
): TextEdit | undefined {
  if (selectionStart !== selectionEnd) return undefined;
  const from = lineStartAt(text, selectionStart);
  const to = lineEndAt(text, selectionStart);
  const line = text.slice(from, to);
  const quote = QUOTE.exec(line)?.[0] ?? '';
  const item = ITEM.exec(line.slice(quote.length));
  const prefix = quote.length + (item?.[0].length ?? 0);
  if (prefix === 0 || selectionStart - from < prefix) return undefined;

  if (line.slice(prefix).trim() === '') {
    // An empty item ends its list, and an empty quoted line its quote.
    const insert = item ? quote : '';
    const at = from + insert.length;
    return { from, to, insert, selectionStart: at, selectionEnd: at };
  }
  let next = quote;
  if (item) {
    const [, indent = '', bullet, number, delimiter = '', gap = ' ', task] = item;
    next += `${indent}${bullet ?? `${Number(number) + 1}${delimiter}`}${gap}${task ? '[ ] ' : ''}`;
  }
  const insert = `\n${next}`;
  const at = selectionStart + insert.length;
  return { from: selectionStart, to: selectionStart, insert, selectionStart: at, selectionEnd: at };
}
