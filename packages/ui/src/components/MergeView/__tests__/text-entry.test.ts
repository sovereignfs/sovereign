import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as text from '../../../text';

const src = fileURLToPath(new URL('../../..', import.meta.url));

/** The modules a file brings in, however deep, by their paths under `src`. */
function reached(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = readFileSync(path.join(src, file), 'utf8');
  for (const [, from = ''] of source.matchAll(/from '([^']+)'/g)) {
    if (!from.startsWith('.')) seen.add(from);
    else reached(`${path.join(path.dirname(file), from)}.ts`, seen);
  }
  return seen;
}

describe('the text entry', () => {
  it('gives a server what it needs to compare and merge', () => {
    expect(Object.keys(text).sort()).toEqual([
      'diffLines',
      'diffWords',
      'joinLines',
      'mergeText',
      'resolveMerge',
      'splitLines',
    ]);
  });

  it('reaches nothing but its own pure modules: no React, nothing of a page, no ‘use client’', () => {
    for (const file of reached('text.ts')) {
      expect(file.startsWith('text'), file).toBe(true);
      expect(readFileSync(path.join(src, file), 'utf8'), file).not.toMatch(
        /^['"]use client['"]|\b(window|document)\./m,
      );
    }
  });
});
