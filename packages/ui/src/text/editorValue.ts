/**
 * A browser's `textarea` gives back every line break as `\n`, whatever it was given. These two functions let an editor show a text in
 * one and still keep each line's own break, the byte order mark and a missing final line break: a person never loses bytes they did
 * not touch. Pure: no React, no browser.
 */
import { diffSequences } from './diff';
import { dominantEnding, joinLines, splitLines, type LineEnding, type TextLine } from './lines';

const BOM = '\uFEFF';

/** What a `textarea` holds for a text: no byte order mark, and every line break a `\n`. */
export function toEditorValue(text: string): string {
  const body = text.startsWith(BOM) ? text.slice(1) : text;
  return body.includes('\r') ? body.replace(/\r\n?/g, '\n') : body;
}

/**
 * The text after a person changed what the editor showed for `previous` (`toEditorValue(previous)`) into `edited`. A line they did not
 * touch keeps its break; a new line gets the text's usual one; a changed last line of a stretch keeps the break that stretch ended
 * with. `toEditorValue` of the result is `edited` (but for a byte order mark typed at the very start, which is taken as the mark).
 */
export function fromEditorValue(previous: string, edited: string): string {
  if (edited === toEditorValue(previous)) return previous;
  const mark = previous.startsWith(BOM) ? BOM : '';
  const before = splitLines(mark ? previous.slice(1) : previous);
  const after = splitLines(edited);
  const usual = dominantEnding(before);

  if (before.every((line) => line.ending === '' || line.ending === usual)) {
    return mark + (usual === '\n' ? edited : edited.replace(/\n/g, usual));
  }

  const result: TextLine[] = [];
  const runs = diffSequences(
    before.map((line) => line.text),
    after.map((line) => line.text),
  );
  for (const run of runs) {
    for (let j = run.bStart; j < run.bEnd; j++) {
      const line = after[j] as TextLine;
      if (line.ending === '') {
        result.push(line);
        continue;
      }
      let own: LineEnding | undefined;
      if (run.equal) own = before[run.aStart + (j - run.bStart)]?.ending;
      else if (j === run.bEnd - 1 && run.aEnd > run.aStart) own = before[run.aEnd - 1]?.ending;
      else if (j - run.bStart < run.aEnd - run.aStart - 1) {
        own = before[run.aStart + (j - run.bStart)]?.ending;
      }
      result.push({ text: line.text, ending: own || usual });
    }
  }
  // A lone `\r` before an empty line's `\n` would read as one break, `\r\n`, and a line would be lost.
  for (let i = 1; i < result.length; i++) {
    const line = result[i] as TextLine;
    if (line.text === '' && line.ending === '\n' && result[i - 1]?.ending === '\r') {
      result[i] = { text: '', ending: '\r' };
    }
  }
  return mark + joinLines(result);
}
