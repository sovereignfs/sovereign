import { describe, expect, it } from 'vitest';
import { diffLines, diffWords } from '../../../text/compare';
import { joinLines } from '../../../text/lines';
import { mergeText, resolveMerge, type MergePart, type TextMerge } from '../../../text/merge';

function random(seed: number) {
  return (below: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * below);
  };
}

/** A text and two changes of it, with mixed line breaks and sometimes none at the end. */
function triples(seed: number, rounds: number) {
  const next = random(seed);
  const line = () => ['a', 'b', 'c', '', `n${next(9)}`][next(5)] ?? '';
  const ending = () => ['\n', '\n', '\n', '\r\n', '\r'][next(5)] ?? '\n';
  const out: [string, string, string][] = [];
  for (let round = 0; round < rounds; round++) {
    const base = Array.from({ length: next(8) }, () => line() + ending());
    const change = () => {
      const copy = [...base];
      for (let i = next(3); i >= 0; i--) {
        const at = next(copy.length + 1);
        copy.splice(at, next(3), ...Array.from({ length: next(3) }, () => line() + ending()));
      }
      let text = copy.join('');
      if (next(4) === 0) text = text.replace(/(\r\n|\r|\n)$/, '');
      return text;
    };
    let text = base.join('');
    if (next(4) === 0) text = text.replace(/(\r\n|\r|\n)$/, '');
    out.push([text, change(), change()]);
  }
  return out;
}

const side = (merge: TextMerge, name: 'base' | 'ours' | 'theirs') =>
  merge.parts.map((part) => joinLines(part[name])).join('');
const choose = <T>(merge: TextMerge, choice: T) => Array<T>(merge.conflicts).fill(choice);
const kinds = (merge: TextMerge) => merge.parts.map((part) => part.kind);

describe('merging three texts', () => {
  const cases = triples(5, 6000);

  it('splits all three texts into parts that make them again, byte for byte', () => {
    for (const [base, ours, theirs] of cases) {
      const merge = mergeText(base, ours, theirs);
      const context = JSON.stringify({ base, ours, theirs });
      expect(side(merge, 'base'), context).toBe(base);
      expect(side(merge, 'ours'), context).toBe(ours);
      expect(side(merge, 'theirs'), context).toBe(theirs);
      expect(merge.conflicts).toBe(merge.parts.filter((part) => part.kind === 'conflict').length);
    }
  });

  it('says truly of each part who changed it', () => {
    for (const [base, ours, theirs] of cases) {
      for (const part of mergeText(base, ours, theirs).parts) {
        const [b, o, t] = [part.base, part.ours, part.theirs].map(joinLines);
        const context = JSON.stringify({ base, ours, theirs, part });
        if (part.kind === 'same') expect([o, t], context).toEqual([b, b]);
        if (part.kind === 'ours') expect(t === b && o !== b, context).toBe(true);
        if (part.kind === 'theirs') expect(o === b && t !== b, context).toBe(true);
        if (part.kind === 'both') expect(o === t && o !== b, context).toBe(true);
        // Nothing both changed differently is anything but a conflict.
        if (part.kind === 'conflict') expect(o !== t, context).toBe(true);
      }
    }
  });

  it('gives a side back when the other made no change, or the same one', () => {
    for (const [base, ours] of cases) {
      for (const merge of [
        mergeText(base, ours, base),
        mergeText(base, base, ours),
        mergeText(base, ours, ours),
      ]) {
        expect(merge.conflicts).toBe(0);
        expect(resolveMerge(merge)).toEqual({ text: ours, open: 0 });
      }
    }
  });

  it('applies the changes only one side made', () => {
    const base = 'one\ntwo\nthree\nfour\nfive\n';
    const merge = mergeText(base, base.replace('one', 'ONE'), base.replace('five', 'FIVE'));
    expect(kinds(merge)).toEqual(['ours', 'same', 'theirs']);
    expect(resolveMerge(merge).text).toBe('ONE\ntwo\nthree\nfour\nFIVE\n');
  });

  it('calls changes to the same line, or to touching lines, a conflict', () => {
    const base = 'one\ntwo\nthree\n';
    expect(mergeText(base, 'one\n2\nthree\n', 'one\nTWO\nthree\n').conflicts).toBe(1);
    expect(mergeText(base, 'ONE\ntwo\nthree\n', 'one\nTWO\nthree\n').conflicts).toBe(1);
    expect(mergeText(base, 'one\ntwo\nx\nthree\n', 'one\ntwo\ny\nthree\n').conflicts).toBe(1);
    expect(mergeText(base, 'one\nthree\n', 'one\nTWO\nthree\n').conflicts).toBe(1);
    expect(mergeText('', 'a', 'b').conflicts).toBe(1);
  });

  it('chooses nothing for the person', () => {
    const merge = mergeText('x\n', 'a\n', 'b\n');
    expect(resolveMerge(merge)).toEqual({ text: null, open: 1 });
    expect(resolveMerge(merge, [undefined])).toEqual({ text: null, open: 1 });
    expect(resolveMerge(merge, ['ours']).text).toBe('a\n');
    expect(resolveMerge(merge, ['theirs']).text).toBe('b\n');
    expect(resolveMerge(merge, ['both']).text).toBe('a\nb\n');
    expect(resolveMerge(merge, [{ text: 'typed\n' }]).text).toBe('typed\n');
    expect(resolveMerge(merge, [{ text: '' }]).text).toBe('');
  });

  it('waits for every conflict', () => {
    const base = '1\n2\n3\n4\n5\n';
    const merge = mergeText(base, 'a\n2\n3\n4\nb\n', 'c\n2\n3\n4\nd\n');
    expect(merge.conflicts).toBe(2);
    expect(resolveMerge(merge, ['ours'])).toEqual({ text: null, open: 1 });
    expect(resolveMerge(merge, ['ours', 'theirs']).text).toBe('a\n2\n3\n4\nd\n');
  });

  it('puts a line break between two pieces where the first has none', () => {
    const crlf = mergeText('x\r\ny', 'x\r\na', 'x\r\nb');
    expect(resolveMerge(crlf, ['both']).text).toBe('x\r\na\r\nb');
    const typed = mergeText('1\n2\n3\n', 'a\n2\n3\n', 'b\n2\n3\n');
    expect(resolveMerge(typed, [{ text: 'mine' }]).text).toBe('mine\n2\n3\n');
  });

  it('makes a result of its sources’ own lines whatever the choice', () => {
    for (const [base, ours, theirs] of cases) {
      const merge = mergeText(base, ours, theirs);
      const part = (p: MergePart, pick: 'ours' | 'theirs') =>
        joinLines(
          p.kind === 'same'
            ? p.base
            : p.kind === 'theirs'
              ? p.theirs
              : p.kind === 'conflict'
                ? p[pick]
                : p.ours,
        );
      for (const pick of ['ours', 'theirs'] as const) {
        const text = resolveMerge(merge, choose(merge, pick)).text ?? '';
        // But for a line break put between two pieces, the text is the parts' own bytes in order.
        let rest = text;
        for (const piece of merge.parts.map((p) => part(p, pick))) {
          if (!piece) continue;
          const at = rest.indexOf(piece);
          expect(at, JSON.stringify({ base, ours, theirs, pick })).toBeGreaterThanOrEqual(0);
          expect(['', '\n', '\r\n', '\r']).toContain(rest.slice(0, at));
          rest = rest.slice(at + piece.length);
        }
        expect(rest).toBe('');
      }
    }
  });
});

describe('comparing two texts', () => {
  it('compares whole lines with their breaks', () => {
    expect(diffLines('a\nb\n', 'a\r\nb\n')).toEqual([
      {
        equal: false,
        before: [{ text: 'a', ending: '\n' }],
        after: [{ text: 'a', ending: '\r\n' }],
      },
      { equal: true, before: [{ text: 'b', ending: '\n' }], after: [{ text: 'b', ending: '\n' }] },
    ]);
    expect(diffLines('', '')).toEqual([]);
  });

  it('gives both texts back from its changes', () => {
    for (const [base, ours] of triples(9, 2000)) {
      const changes = diffLines(base, ours);
      expect(changes.map((change) => joinLines(change.before)).join('')).toBe(base);
      expect(changes.map((change) => joinLines(change.after)).join('')).toBe(ours);
    }
  });

  it('compares the words of a line', () => {
    expect(diffWords('the old cat, sat', 'the new cat, sat.')).toEqual([
      { equal: true, before: 'the ', after: 'the ' },
      { equal: false, before: 'old', after: 'new' },
      { equal: true, before: ' cat, sat', after: ' cat, sat' },
      { equal: false, before: '', after: '.' },
    ]);
    const accented = diffWords('naïve café', 'naive café');
    expect(accented.filter((word) => !word.equal)).toEqual([
      { equal: false, before: 'naïve', after: 'naive' },
    ]);
  });
});
