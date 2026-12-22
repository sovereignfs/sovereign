/** What keeps the playground from becoming an app of its own: a screen is made of the design system alone (docs/playground.md). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = fileURLToPath(new URL('..', import.meta.url));
const filesUnder = (dir: string) =>
  readdirSync(path.join(src, dir), { recursive: true, encoding: 'utf8' }).map((file) =>
    path.join(dir, file),
  );

/** What in a screen's source is styling of its own, or comes from anywhere but React, the design system and the playground. */
export function breaches(source: string): string[] {
  const found = [...source.matchAll(/\b(style|className)=/g)].map((match) => `${match[1]}=`);
  for (const [, from = ''] of source.matchAll(/from '([^']+)'/g))
    if (!['react', '@sovereignfs/ui'].includes(from) && !from.startsWith('.')) found.push(from);
  return found;
}

describe('the screens', () => {
  it('have no stylesheet', () => {
    expect(filesUnder('screens').filter((file) => !/\.tsx?$/.test(file))).toEqual([]);
  });

  it.each(filesUnder('screens').filter((file) => /\.tsx?$/.test(file)))(
    '%s styles nothing itself and imports only the design system',
    (file) => {
      expect(breaches(readFileSync(path.join(src, file), 'utf8'))).toEqual([]);
    },
  );

  it('would be caught doing it', () => {
    expect(breaches(`import x from 'next/link'; <div style={{ gap: 3 }} className="a" />`)).toEqual(
      ['style=', 'className=', 'next/link'],
    );
  });
});
