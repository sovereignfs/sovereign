import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const theme = readFileSync(join(import.meta.dirname, 'theme.css'), 'utf8');
const tokens = new Map(
  [...theme.matchAll(/--k-([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(
    ([, name, light, dark]) => [name, { light, dark }] as [string, Record<string, string>],
  ),
);

function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe('the theme', () => {
  const TEXT: [string, string[]][] = [
    ['ink', ['page', 'sunk', 'raised', 'soft', 'chosen', 'over-soft']],
    ['quiet', ['page', 'sunk', 'raised', 'soft']],
    ['over', ['page', 'raised', 'soft', 'over-soft']],
    ['on-strong', ['strong']],
  ];
  it.each(['light', 'dark'])('has text that can be read, in %s', (mode) => {
    const of = (name: string) => tokens.get(name)?.[mode] ?? 'missing';
    for (const [text, grounds] of TEXT)
      for (const ground of grounds)
        expect(contrast(of(text), of(ground)), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    // The edge of what can be pressed is no text, and has to be seen.
    for (const ground of ['page', 'raised'])
      expect(contrast(of('edge'), of(ground)), `edge on ${ground}`).toBeGreaterThanOrEqual(3);
    // What is solid, in the marks and the bars of what is left, beside what is not.
    expect(contrast(of('ink'), of('bar-light')), 'ink on bar-light').toBeGreaterThanOrEqual(3);
  });

  it('is the only place with a colour, and everything it is asked for is in it', () => {
    // An app checks its own files the same way.
    const files = readdirSync(import.meta.dirname, { encoding: 'utf8' })
      .filter((file) => /\.(css|tsx)$/.test(file))
      .map((file) => join(import.meta.dirname, file));
    expect(files.length).toBeGreaterThan(5);
    const known = new Set([...theme.matchAll(/(--k-[\w-]+):/g)].map(([, name]) => name));
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      if (!file.endsWith('theme.css'))
        expect(text, file).not.toMatch(/#[0-9a-f]{3,8}\b(?=[;'",) ])|\b(rgba?|hsla?|oklch)\(/i);
      for (const [, name] of text.matchAll(/var\((--k-[\w-]+)/g))
        expect(known.has(name), `${file}: ${name}`).toBe(true);
    }
  });
});
