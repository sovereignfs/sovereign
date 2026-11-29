/**
 * Colours for Markdown and MDX, line by line, for an editor to lay under the text typed. It is a highlighter and not a parser: it
 * says what a stretch looks like, never what the text means. Every character of a line is in exactly one of its tokens, so the
 * coloured copy lines up with the text. Each line costs time in proportion to its length. Pure: no React, no browser.
 */

export type SyntaxKind =
  'marker' | 'heading' | 'link' | 'url' | 'code' | 'keyword' | 'tag' | 'string' | 'comment';

export type HighlightLanguage = 'markdown' | 'mdx' | 'text';

export interface SyntaxToken {
  /** What it looks like, or `null` for plain text. */
  readonly kind: SyntaxKind | null;
  readonly text: string;
}

/** What a line leaves open for the next one. */
interface State {
  readonly mode:
    'start' | 'markdown' | 'frontmatter' | 'fence' | 'comment' | 'esm' | 'tag' | 'expression';
  /** The run that opened a code fence. */
  readonly fence?: string;
  /** Open braces of an expression. */
  readonly depth?: number;
  /** The quote of an attribute value still open. */
  readonly quote?: string;
  /** An expression is an attribute's, and a tag goes on after it. */
  readonly inTag?: boolean;
  /** The line before was a paragraph's text. */
  readonly paragraph?: boolean;
}

const START: State = { mode: 'start' };
const TEXT: State = { mode: 'markdown' };
const PARAGRAPH: State = { mode: 'markdown', paragraph: true };

class Line {
  readonly tokens: SyntaxToken[] = [];

  constructor(readonly text: string) {}

  /** Adds `text[from..to)` as one kind, joining it to the token before when that is of the same kind. */
  add(kind: SyntaxKind | null, from: number, to: number): number {
    if (to <= from) return from;
    const piece = this.text.slice(from, to);
    const last = this.tokens[this.tokens.length - 1];
    if (last && last.kind === kind) {
      this.tokens[this.tokens.length - 1] = { kind, text: last.text + piece };
    } else {
      this.tokens.push({ kind, text: piece });
    }
    return to;
  }
}

/** Where a sticky pattern that matches at `at` ends, or `at` itself. */
function match(pattern: RegExp, text: string, at: number): number {
  pattern.lastIndex = at;
  return pattern.test(text) ? pattern.lastIndex : at;
}

const SPACE = /[ \t]+/y;
const QUOTE_MARK = / {0,3}>[ \t]?/y;
const FENCE = /`{3,}|~{3,}/y;
const HEADING = /#{1,6}(?=[ \t]|$)/y;
const LIST = /(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$)/y;
const TASK = /\[[ xX]\](?=[ \t]|$)/y;
const ESM = /(?:import|export)(?=[ \t{*]|$)/y;
const NOT_SPACE = /[^ \t]+/y;
const AUTOLINK = /<(?:[A-Za-z][A-Za-z0-9+.-]{1,31}:[^ \t<>]*|[^ \t<>@]+@[^ \t<>]+)>/y;
const TAG_OPEN = /<\/?(?:[A-Za-z][A-Za-z0-9_.:-]*(?=[ \t/>]|$)|(?=>))/y;
const ATTRIBUTE = /[^ \t=/>{}"']+/y;
const BARE_URL = /https?:\/\/[^ \t<>]*/y;
const PLAIN = /[^\\`<{![*_~h]+/y;
const WORD = /[A-Za-z_$][A-Za-z0-9_$]*/y;
const ESCAPABLE = /[!-/:-@[-`{-~]/;
const ALPHANUMERIC = /[\p{L}\p{N}]/u;
const JS_KEYWORDS = new Set(
  'as async await class const default else export extends false for from function if import in let new null of return true type var'.split(
    ' ',
  ),
);

/** Whether a stretch is nothing but one of `marks` three times or more, spaces aside: a rule. */
function isRule(text: string, at: number): boolean {
  const mark = text[at];
  if (mark !== '-' && mark !== '*' && mark !== '_') return false;
  let count = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === mark) count++;
    else if (text[i] !== ' ' && text[i] !== '\t') return false;
  }
  return count >= 3;
}

/** Whether what is left of a line is made only of `allowed`, and has each of `needed`. */
function onlyOf(text: string, at: number, allowed: string, needed: readonly string[]): boolean {
  for (let i = at; i < text.length; i++) if (!allowed.includes(text[i] as string)) return false;
  return needed.every((mark) => text.indexOf(mark, at) !== -1);
}

/** For each opening mark of a pair, where the mark that closes it is, escapes and code spans passed over. */
function pairs(text: string, code: ReadonlyMap<number, number>): Map<number, number> {
  const found = new Map<number, number>();
  const square: number[] = [];
  const round: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const span = code.get(i);
    if (span !== undefined) {
      i = span - 1;
      continue;
    }
    const char = text[i];
    if (char === '\\') i++;
    else if (char === '[') square.push(i);
    else if (char === '(') round.push(i);
    else if (char === ']' || char === ')') {
      const open = (char === ']' ? square : round).pop();
      if (open !== undefined) found.set(open, i);
    }
  }
  return found;
}

/** Where each code span of a line starts, and where it ends: a run of backticks closes with the next run of the same length. */
function codeSpans(text: string): Map<number, number> {
  const runs: { at: number; length: number }[] = [];
  for (let at = text.indexOf('`'); at !== -1;) {
    let end = at;
    while (text[end] === '`') end++;
    runs.push({ at, length: end - at });
    at = text.indexOf('`', end);
  }
  // For each run, the next one as long as it: found from the end.
  const next = new Array<number>(runs.length).fill(-1);
  const seen = new Map<number, number>();
  for (let i = runs.length - 1; i >= 0; i--) {
    const { length } = runs[i] as { length: number };
    next[i] = seen.get(length) ?? -1;
    seen.set(length, i);
  }
  const spans = new Map<number, number>();
  for (let i = 0; i < runs.length;) {
    const open = runs[i] as { at: number; length: number };
    const close = runs[next[i] as number];
    // A backtick after a backslash is text.
    let slashes = 0;
    while (text[open.at - 1 - slashes] === '\\') slashes++;
    if (!close || slashes % 2 === 1) {
      i++;
      continue;
    }
    spans.set(open.at, close.at + close.length);
    i = (next[i] as number) + 1;
  }
  return spans;
}

/** The inside of `{…}`, from `at`, with `depth` braces open. Gives where it stopped and how many are still open. */
function expression(line: Line, at: number, depth: number): { at: number; depth: number } {
  const { text } = line;
  let plain = at;
  let i = at;
  while (i < text.length) {
    const char = text[i];
    if (char === '{') {
      depth++;
      i++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) {
        line.add('code', plain, i);
        return { at: line.add('marker', i, i + 1), depth };
      }
      i++;
    } else if (char === '"' || char === "'" || char === '`') {
      line.add('code', plain, i);
      const end = text.indexOf(char, i + 1);
      i = line.add('string', i, end === -1 ? text.length : end + 1);
      plain = i;
    } else if (char === '/' && text[i + 1] === '*') {
      line.add('code', plain, i);
      const end = text.indexOf('*/', i + 2);
      i = line.add('comment', i, end === -1 ? text.length : end + 2);
      plain = i;
    } else {
      i++;
    }
  }
  line.add('code', plain, i);
  return { at: i, depth };
}

/** A tag's attributes, from `at`. Gives where the tag ended, or what it leaves open. */
function attributes(
  line: Line,
  at: number,
  quote: string | undefined,
): { at: number; open?: State } {
  const { text } = line;
  let i = at;
  if (quote) {
    const end = text.indexOf(quote, i);
    if (end === -1) {
      return { at: line.add('string', i, text.length), open: { mode: 'tag', quote } };
    }
    i = line.add('string', i, end + 1);
  }
  while (i < text.length) {
    const char = text[i] as string;
    if (char === '>') return { at: line.add('tag', i, i + 1) };
    if (char === '/' && text[i + 1] === '>') return { at: line.add('tag', i, i + 2) };
    if (char === '"' || char === "'") {
      const end = text.indexOf(char, i + 1);
      if (end === -1) {
        return { at: line.add('string', i, text.length), open: { mode: 'tag', quote: char } };
      }
      i = line.add('string', i, end + 1);
    } else if (char === '{') {
      line.add('marker', i, i + 1);
      const result = expression(line, i + 1, 1);
      i = result.at;
      if (result.depth > 0) {
        return { at: i, open: { mode: 'expression', depth: result.depth, inTag: true } };
      }
    } else if (char === '=') {
      i = line.add('marker', i, i + 1);
    } else {
      const end = match(ATTRIBUTE, text, i);
      i = end > i ? line.add('keyword', i, end) : line.add(null, i, i + 1);
    }
  }
  return { at: i, open: { mode: 'tag' } };
}

/** Text within a block, from `from`: code, links, tags, emphasis and, in MDX, expressions. Gives what it leaves open. */
function inline(line: Line, from: number, language: HighlightLanguage): State | undefined {
  const { text } = line;
  const code = codeSpans(text);
  const closing = pairs(text, code);
  let i = from;
  while (i < text.length) {
    const char = text[i] as string;
    const span = code.get(i);
    if (span !== undefined) {
      let ticks = i;
      while (text[ticks] === '`') ticks++;
      const length = ticks - i;
      line.add('marker', i, ticks);
      line.add('code', ticks, span - length);
      i = line.add('marker', span - length, span);
      continue;
    }
    if (char === '\\' && ESCAPABLE.test(text[i + 1] ?? '')) {
      line.add('marker', i, i + 1);
      i = line.add(null, i + 1, i + 2);
      continue;
    }
    if (char === '<') {
      if (text.startsWith('<!--', i)) {
        const end = text.indexOf('-->', i + 4);
        i = line.add('comment', i, end === -1 ? text.length : end + 3);
        if (end === -1) return { mode: 'comment' };
        continue;
      }
      const auto = match(AUTOLINK, text, i);
      if (auto > i) {
        line.add('marker', i, i + 1);
        line.add('url', i + 1, auto - 1);
        i = line.add('marker', auto - 1, auto);
        continue;
      }
      const name = match(TAG_OPEN, text, i);
      if (name > i) {
        line.add('tag', i, name);
        const result = attributes(line, name, undefined);
        i = result.at;
        if (result.open) return result.open;
        continue;
      }
    }
    if (char === '{' && language === 'mdx') {
      line.add('marker', i, i + 1);
      const result = expression(line, i + 1, 1);
      i = result.at;
      if (result.depth > 0) return { mode: 'expression', depth: result.depth };
      continue;
    }
    if (char === '[' || (char === '!' && text[i + 1] === '[')) {
      const open = char === '!' ? i + 1 : i;
      const close = closing.get(open);
      if (close !== undefined) {
        const next = text[close + 1];
        const end = next === '(' || next === '[' ? closing.get(close + 1) : undefined;
        if (end !== undefined) {
          line.add('marker', i, open + 1);
          line.add('link', open + 1, close);
          line.add('marker', close, close + 2);
          if (next === '[') {
            line.add('url', close + 2, end);
          } else {
            const start = Math.min(match(SPACE, text, close + 2), end);
            line.add(null, close + 2, start);
            const target = Math.min(match(NOT_SPACE, text, start), end);
            line.add('url', start, target);
            line.add('string', target, end);
          }
          i = line.add('marker', end, end + 1);
          continue;
        }
        if (text[open + 1] === '^') {
          i = line.add('link', i, close + 1);
          continue;
        }
      }
      i = line.add(null, i, open + 1);
      continue;
    }
    if (char === '*' || char === '_' || char === '~') {
      let end = i;
      while (text[end] === char) end++;
      const before = text[i - 1] ?? ' ';
      const after = text[end] ?? ' ';
      const alone = /\s/.test(before) && /\s/.test(after);
      const withinWord = char === '_' && ALPHANUMERIC.test(before) && ALPHANUMERIC.test(after);
      i = line.add(alone || withinWord ? null : 'marker', i, end);
      continue;
    }
    if (char === 'h' && !ALPHANUMERIC.test(text[i - 1] ?? '')) {
      let end = match(BARE_URL, text, i);
      while (end > i && '.,;:!?\'"*_~)]'.includes(text[end - 1] as string)) end--;
      if (end > i) {
        i = line.add('url', i, end);
        continue;
      }
    }
    const plain = match(PLAIN, text, i);
    i = line.add(null, i, plain > i ? plain : i + 1);
  }
  return undefined;
}

/** A line of the JavaScript an MDX file imports and exports with. */
function script(line: Line, from: number): void {
  const { text } = line;
  let i = from;
  while (i < text.length) {
    const char = text[i] as string;
    if (char === '"' || char === "'" || char === '`') {
      const end = text.indexOf(char, i + 1);
      i = line.add('string', i, end === -1 ? text.length : end + 1);
    } else if (char === '/' && text[i + 1] === '/') {
      i = line.add('comment', i, text.length);
    } else {
      const end = match(WORD, text, i);
      if (end > i) {
        i = line.add(JS_KEYWORDS.has(text.slice(i, end)) ? 'keyword' : null, i, end);
      } else {
        i = line.add(null, i, i + 1);
      }
    }
  }
}

function frontmatter(line: Line): State {
  const { text } = line;
  const trimmed = text.trimEnd();
  if (trimmed === '---' || trimmed === '...') {
    line.add('marker', 0, text.length);
    return TEXT;
  }
  let i = match(SPACE, text, 0);
  line.add(null, 0, i);
  if (text[i] === '#') {
    line.add('comment', i, text.length);
    return { mode: 'frontmatter' };
  }
  if (text[i] === '-' && (text[i + 1] === ' ' || i + 1 === text.length)) {
    i = line.add('marker', i, i + 1);
    const after = match(SPACE, text, i);
    i = line.add(null, i, after);
  }
  // A key ends at the first colon that a space or the end of the line follows.
  for (let colon = text.indexOf(':', i); colon !== -1; colon = text.indexOf(':', colon + 1)) {
    const next = text[colon + 1];
    if (next !== undefined && next !== ' ' && next !== '\t') continue;
    if (text[i] !== '"' && text[i] !== "'") line.add('keyword', i, colon);
    else line.add('string', i, colon);
    i = line.add('marker', colon, colon + 1);
    break;
  }
  const value = match(SPACE, text, i);
  i = line.add(null, i, value);
  line.add(text[i] === '"' || text[i] === "'" ? 'string' : null, i, text.length);
  return { mode: 'frontmatter' };
}

/** A line of Markdown outside every open construct. */
function block(line: Line, state: State, language: HighlightLanguage): State {
  const { text } = line;
  let i = 0;
  for (let end = match(QUOTE_MARK, text, i); end > i; end = match(QUOTE_MARK, text, i)) {
    i = line.add('marker', i, end);
  }
  const indented = match(SPACE, text, i);
  const indent = indented - i;
  i = line.add(null, i, indented);
  if (i >= text.length) return TEXT;

  const fence = match(FENCE, text, i);
  if (fence > i && !(text[i] === '`' && text.indexOf('`', fence) !== -1)) {
    const run = text.slice(i, fence);
    line.add('marker', i, fence);
    line.add('keyword', fence, text.length);
    return { mode: 'fence', fence: run };
  }
  const hashes = match(HEADING, text, i);
  if (hashes > i && indent <= 3) {
    line.add('marker', i, hashes);
    const start = match(SPACE, text, hashes);
    line.add(null, hashes, start);
    // A closing run of `#`, with a space before it.
    let end = text.length;
    while (end > start && (text[end - 1] === ' ' || text[end - 1] === '\t')) end--;
    let closing = end;
    while (closing > start && text[closing - 1] === '#') closing--;
    if (closing < end && closing > start && text[closing - 1] === ' ') {
      line.add('heading', start, closing - 1);
      line.add(null, closing - 1, closing);
      line.add('marker', closing, text.length);
    } else {
      line.add('heading', start, text.length);
    }
    return TEXT;
  }
  const underline = state.paragraph && (text[i] === '=' || text[i] === '-');
  if (indent <= 3 && (isRule(text, i) || (underline && onlyOf(text, i, `${text[i]} \t`, [])))) {
    line.add('marker', i, text.length);
    return TEXT;
  }
  const item = match(LIST, text, i);
  if (item > i) {
    line.add('marker', i, item);
    const start = match(SPACE, text, item);
    line.add(null, item, start);
    const task = match(TASK, text, start);
    line.add('marker', start, task);
    return inline(line, task, language) ?? PARAGRAPH;
  }
  if (onlyOf(text, i, '|-: \t', ['|', '-'])) {
    line.add('marker', i, text.length);
    return TEXT;
  }
  if (text[i] === '[' && indent <= 3) {
    const close = text.indexOf(']', i + 1);
    if (close !== -1 && text[close + 1] === ':') {
      line.add('marker', i, i + 1);
      line.add('link', i + 1, close);
      line.add('marker', close, close + 2);
      const start = match(SPACE, text, close + 2);
      line.add(null, close + 2, start);
      const target = match(NOT_SPACE, text, start);
      line.add('url', start, target);
      line.add('string', target, text.length);
      return TEXT;
    }
  }
  if (language === 'mdx' && i === 0 && !state.paragraph && match(ESM, text, 0) > 0) {
    script(line, 0);
    return { mode: 'esm' };
  }
  if (text[i] === '|') {
    // A table row: its pipes, and each cell as text.
    const code = codeSpans(text);
    let from = i;
    for (let at = i; at < text.length; at++) {
      const span = code.get(at);
      if (span !== undefined) at = span - 1;
      else if (text[at] === '\\') at++;
      else if (text[at] === '|') {
        const cell = new Line(text.slice(from, at));
        inline(cell, 0, language);
        let offset = from;
        for (const token of cell.tokens) {
          offset = line.add(token.kind, offset, offset + token.text.length);
        }
        line.add('marker', at, at + 1);
        from = at + 1;
      }
    }
    inline(line, from, language);
    return TEXT;
  }
  return inline(line, i, language) ?? PARAGRAPH;
}

function highlightLine(
  text: string,
  state: State,
  language: HighlightLanguage,
): { tokens: SyntaxToken[]; state: State } {
  const line = new Line(text);
  const done = (next: State) => ({ tokens: line.tokens, state: next });
  if (language === 'text') {
    line.add(null, 0, text.length);
    return done(TEXT);
  }
  switch (state.mode) {
    case 'start':
      if (text.trimEnd() === '---') {
        line.add('marker', 0, text.length);
        return done({ mode: 'frontmatter' });
      }
      return done(block(line, TEXT, language));
    case 'frontmatter':
      return done(frontmatter(line));
    case 'fence': {
      let i = 0;
      while (text[i] === ' ' || text[i] === '\t' || text[i] === '>') i++;
      const end = match(FENCE, text, i);
      const closes =
        end > i &&
        text[i] === state.fence?.[0] &&
        end - i >= (state.fence?.length ?? 3) &&
        text.slice(end).trim() === '';
      if (!closes) {
        line.add('code', 0, text.length);
        return done(state);
      }
      line.add(null, 0, i);
      line.add('marker', i, text.length);
      return done(TEXT);
    }
    case 'comment': {
      const end = text.indexOf('-->');
      if (end === -1) {
        line.add('comment', 0, text.length);
        return done(state);
      }
      line.add('comment', 0, end + 3);
      return done(inline(line, end + 3, language) ?? PARAGRAPH);
    }
    case 'esm':
      // An MDX import or export runs to the next empty line.
      if (text.trim() === '') {
        line.add(null, 0, text.length);
        return done(TEXT);
      }
      script(line, 0);
      return done(state);
    case 'tag': {
      const result = attributes(line, 0, state.quote);
      if (result.open) return done(result.open);
      return done(inline(line, result.at, language) ?? PARAGRAPH);
    }
    case 'expression': {
      const result = expression(line, 0, state.depth ?? 1);
      if (result.depth > 0) return done({ ...state, depth: result.depth });
      if (state.inTag) {
        const tag = attributes(line, result.at, undefined);
        if (tag.open) return done(tag.open);
        return done(inline(line, tag.at, language) ?? PARAGRAPH);
      }
      return done(inline(line, result.at, language) ?? PARAGRAPH);
    }
    default:
      return done(block(line, state, language));
  }
}

const key = (state: State) =>
  `${state.mode} ${state.fence ?? ''} ${state.depth ?? ''} ${state.quote ?? ''} ${state.inTag ? 1 : 0}${state.paragraph ? 1 : 0}`;

export interface Highlighter {
  /** The tokens of each line of a text whose line breaks are `\n`. A line that has not changed gives the same array as before. */
  highlight(text: string): readonly (readonly SyntaxToken[])[];
}

/** A highlighter that remembers the lines of the last text it was given, so that typing colours only what changed. */
export function createHighlighter(language: HighlightLanguage): Highlighter {
  let seen = new Map<string, { tokens: SyntaxToken[]; state: State }>();
  return {
    highlight(text) {
      const next: typeof seen = new Map();
      let state = START;
      const lines = text.split('\n').map((line) => {
        const id = `${key(state)}\n${line}`;
        const result = next.get(id) ?? seen.get(id) ?? highlightLine(line, state, language);
        next.set(id, result);
        state = result.state;
        return result.tokens;
      });
      seen = next;
      return lines;
    },
  };
}
