/**
 * A text as its lines, each with the line break that ends it, so that a text can be read, compared and put together again byte for
 * byte. Pure: no React, no browser.
 */

export type LineEnding = '\n' | '\r\n' | '\r' | '';

export interface TextLine {
  readonly text: string;
  /** The line break that ends it, or none for a last line without one. */
  readonly ending: LineEnding;
}

/** The lines of a text. An empty text has none; `joinLines` of the result is the text again. */
export function splitLines(text: string): TextLine[] {
  const lines: TextLine[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code !== 10 && code !== 13) continue;
    const crlf = code === 13 && text.charCodeAt(i + 1) === 10;
    const ending: LineEnding = crlf ? '\r\n' : code === 13 ? '\r' : '\n';
    lines.push({ text: text.slice(start, i), ending });
    if (crlf) i++;
    start = i + 1;
  }
  if (start < text.length) lines.push({ text: text.slice(start), ending: '' });
  return lines;
}

export function joinLines(lines: readonly TextLine[]): string {
  let out = '';
  for (const line of lines) out += line.text + line.ending;
  return out;
}

/** The line break a text uses most, or `\n` for a text with none. The one a new line is given. */
export function dominantEnding(lines: readonly TextLine[]): Exclude<LineEnding, ''> {
  let lf = 0;
  let crlf = 0;
  let cr = 0;
  for (const { ending } of lines) {
    if (ending === '\n') lf++;
    else if (ending === '\r\n') crlf++;
    else if (ending === '\r') cr++;
  }
  if (crlf > lf && crlf >= cr) return '\r\n';
  if (cr > lf && cr > crlf) return '\r';
  return '\n';
}
