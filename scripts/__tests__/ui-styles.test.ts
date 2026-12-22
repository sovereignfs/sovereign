/**
 * Tailwind is inside `packages/ui` only (RFC 0013, `docs/specs/design-system.md` §6.1): what it writes is current, reaches nothing of
 * an app's, and stands on our tokens alone.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classesIn, classProblems, unprefixed } from '../lib/ui-classes';
import { compileStyles, compileTables, STYLESHEET, TABLES } from '../lib/ui-styles';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (file: string) => readFileSync(file, 'utf8');
const SKIPPED = new Set(['node_modules', 'dist', '.next', '.turbo', 'storybook-static']);
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    if (SKIPPED.has(entry)) return [];
    const file = path.join(dir, entry);
    return statSync(file).isDirectory() ? walk(file) : [file];
  });
const sources = walk(path.join(root, 'packages/ui/src')).filter(
  // A test's classes are examples, right and wrong.
  (file) => /\.tsx?$/.test(file) && !file.includes('__tests__'),
);

const work = mkdtempSync(path.join(tmpdir(), 'sv-ui-styles-'));
afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

describe('what is committed', () => {
  it('is what the classes in the source come to: `pnpm generate:ui-styles` writes it', async () => {
    const styles = path.join(work, 'components.css');
    const tables = path.join(work, 'cn-tables.ts');
    await Promise.all([compileStyles(styles), compileTables(tables)]);
    expect(read(STYLESHEET)).toBe(read(styles));
    expect(read(TABLES)).toBe(read(tables));
  });

  it('has no class without our prefix, which would reach an app’s own elements', () => {
    expect(unprefixed(read(STYLESHEET))).toEqual([]);
    expect(unprefixed('.hidden {\n}\n@media print {\n  .flex {\n  }\n}\n.ui\\:flex {\n}')).toEqual([
      '.hidden',
      '.flex',
    ]);
  });

  it('is brought by tokens.css, the one stylesheet an app loads', () => {
    expect(read(path.join(root, 'packages/ui/src/tokens.css'))).toContain(
      "@import './tokens/components.css'",
    );
  });
});

describe('the classes of the design system', () => {
  it('stand on tokens, and each has a rule', () => {
    const css = read(STYLESHEET);
    const problems = sources.flatMap((file) =>
      classProblems(read(file), css).map((problem) => `${path.relative(root, file)}: ${problem}`),
    );
    expect(problems).toEqual([]);
  });

  it('are refused when they do not', () => {
    const css = '.ui\\:hover\\:bg-muted:hover { }';
    expect(classesIn('// ui:flex\ncn("ui:hover:bg-muted mine")')).toEqual(['ui:hover:bg-muted']);
    expect(classProblems('"ui:hover:bg-muted ui:group/menu"', css)).toEqual([]);
    expect(classProblems('"ui:bg-red-500"', css)).toHaveLength(1);
    expect(classProblems('"ui:bg-[#fff]"', css)).toHaveLength(1);
    expect(classProblems('"ui:h-9"', css)).toHaveLength(1);
    expect(classProblems('"ui:h-[36px]"', css)[0]).toContain("a control's height");
    expect(classProblems('"dark:bg-muted"', css)).toHaveLength(1);
  });
});

describe('the theme', () => {
  let css = '';
  beforeAll(async () => {
    const theme = read(path.join(root, 'packages/ui/tailwind.css')).replace(
      /@source not? ?'[^']+';|@source '[^']+';/g,
      '',
    );
    // Beside the package's own, where `tailwindcss` can be found.
    const input = path.join(root, 'packages/ui', `.theme-${String(process.pid)}.css`);
    writeFileSync(
      input,
      `${theme}\n@source inline("ui:bg-primary ui:h-control-md ui:rounded-lg ui:phone:h-touch ui:hover:bg-muted ui:transition-colors ui:bg-red-500 ui:md:flex hidden");`,
    );
    try {
      await compileStyles(path.join(work, 'theme.css'), input);
    } finally {
      rmSync(input);
    }
    css = read(path.join(work, 'theme.css')).replace(/\s+/g, ' ');
  });

  it('writes our tokens in place', () => {
    expect(css).toContain('.ui\\:bg-primary { background-color: var(--sv-color-accent); }');
    expect(css).toContain('.ui\\:h-control-md { height: var(--sv-control-height-md); }');
    expect(css).toContain('.ui\\:rounded-lg { border-radius: var(--sv-radius-lg); }');
    expect(css).toMatch(
      /transition-duration: var\(--tw-duration, var\(--sv-motion-duration-fast\)\)/,
    );
  });

  it('has the one breakpoint, and hovers only where there is a pointer', () => {
    expect(css).toContain('@media (max-width: 768px) { .ui\\:phone\\:h-touch');
    expect(css).toContain('@media (hover: hover) { .ui\\:hover\\:bg-muted:hover');
  });

  it('gives neither Tailwind’s palette nor its breakpoints, and takes no word without the prefix', () => {
    expect(css).not.toContain('red-500');
    expect(css).not.toContain('md\\:');
    expect(css).not.toContain('.hidden');
  });

  it('puts the utilities in no layer, or an app’s `a { color: inherit }` would win over them', () => {
    expect(css).not.toMatch(/@layer (utilities|base|components|theme)/);
    expect(css).toMatch(/(^|[;}] )\.ui\\:bg-primary/);
  });
});

describe('Tailwind and Base UI', () => {
  it('stay inside packages/ui', () => {
    const manifests = ['apps', 'packages', 'tools'].flatMap((dir) =>
      readdirSync(path.join(root, dir)).map((name) => path.join(root, dir, name, 'package.json')),
    );
    for (const file of [...manifests, path.join(root, 'package.json')]) {
      if (file.includes('packages/ui/') || !statSync(file, { throwIfNoEntry: false })) continue;
      const { dependencies, devDependencies } = JSON.parse(read(file)) as Record<string, object>;
      const names = Object.keys({ ...dependencies, ...devDependencies });
      expect(
        names.filter((name) => /tailwind|^@base-ui\//.test(name)),
        file,
      ).toEqual([]);
    }
  });

  it('leave no class of theirs in core or an app', () => {
    const files = ['apps', 'tools'].flatMap((dir) => walk(path.join(root, dir)));
    const pages = files.filter((file) => /\.tsx$/.test(file));
    expect(pages.length).toBeGreaterThan(50);
    expect(pages.filter((file) => classesIn(read(file)).length > 0)).toEqual([]);
  });
});
