/**
 * `docs/specs/design-system.md` makes promises an app relies on. Most can be checked against the package itself, so the ones that
 * can are checked here: a promise that has quietly stopped being true is worse than none.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const spec = read('docs/specs/design-system.md');
const index = read('packages/ui/src/index.ts');
const manifest = JSON.parse(read('packages/ui/package.json')) as {
  dependencies?: object;
  peerDependencies: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  publishConfig: { exports: Record<string, unknown> };
};

const files = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((entry) => {
    const file = path.join(dir, entry);
    return statSync(path.join(root, file)).isDirectory() ? files(file) : [file];
  });
const sources = files('packages/ui/src').filter(
  (file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$|__tests__/.test(file),
);

/** The stable list: every code span in the §3 bullets that name exports. */
const stableList = () => {
  const section = /\*\*Stable\.\*\* Exactly these:([\s\S]*?)\*\*Experimental\.\*\*/.exec(spec);
  return [...(section?.[1] ?? '').matchAll(/`([A-Za-z_]+)`/g)].map((match) => String(match[1]));
};

describe('the stable list', () => {
  it('names only what the package exports', () => {
    const names = stableList();
    expect(names.length).toBeGreaterThan(10);
    for (const name of names) expect(index, name).toMatch(new RegExp(`\\b${name}\\b`));
  });

  it('holds the components the guide’s readers were told are stable', () => {
    expect(stableList()).toEqual(
      expect.arrayContaining(['Button', 'Card', 'FormField', 'Icon', 'Input', 'StatusBadge']),
    );
  });
});

describe('the public stylesheets', () => {
  it('are the ones the package publishes', () => {
    const published = Object.keys(manifest.publishConfig.exports)
      .filter((entry) => entry.endsWith('.css'))
      .map((entry) => entry.replace(/^\.\//, ''));
    expect(published.length).toBeGreaterThan(0);
    for (const entry of published) expect(spec, entry).toContain(path.basename(entry));
  });
});

describe('what using a component needs', () => {
  it('exports one provider, the one the specification names', () => {
    const providers = [...index.matchAll(/\b([A-Z][A-Za-z]*Provider)\b/g)].map((match) => match[1]);
    expect([...new Set(providers)]).toEqual(['ToastProvider']);
    expect(spec).toContain('`ToastProvider`');
  });

  it('fetches nothing', () => {
    for (const file of sources) expect(read(file), file).not.toMatch(/\bfetch\(/);
  });
});

describe('dependencies', () => {
  /** What the components from shadcn/ui stand on (§7), and nothing else. */
  const RUNTIME = ['@base-ui/react', 'class-variance-authority', 'cn'];

  it('has no runtime dependency the specification does not name', () => {
    for (const name of RUNTIME) expect(spec).toContain(`\`${name}\``);
    for (const name of Object.keys(manifest.dependencies ?? {})) expect(RUNTIME).toContain(name);
  });

  it('peers on React 19, and anything else is optional', () => {
    expect(manifest.peerDependencies.react).toMatch(/^\^19\./);
    expect(manifest.peerDependencies['react-dom']).toMatch(/^\^19\./);
    for (const name of Object.keys(manifest.peerDependencies)) {
      if (name === 'react' || name === 'react-dom') continue;
      expect(manifest.peerDependenciesMeta?.[name]?.optional, name).toBe(true);
    }
  });

  const packages = (file: string) =>
    [...read(file).matchAll(/from '([^.'][^']*)'/g)].map((match) => String(match[1]));
  /** What the rich Markdown editor is built on, optional peers its own entries alone may need. */
  const editor = /^(prosemirror-[a-z-]+|mdast-util-[a-z-]+|micromark-extension-gfm)$/;

  it('imports no other Sovereign package and no framework', () => {
    // The optional peers (`@dnd-kit` for reordering, `maplibre-gl` for the map, the editor's) are the only packages besides
    // React.
    const allowed = /^(react|react-dom|react\/jsx-runtime|@dnd-kit\/[a-z]+|maplibre-gl)(\/|$)/;
    const shipped = new Set(
      ['index.ts', 'map.ts', 'text.ts', 'markdown.ts', 'markdown-editor.ts'].flatMap((entry) => [
        ...reached(path.join('packages/ui/src', entry)),
      ]),
    );
    for (const file of sources) {
      for (const name of packages(file)) {
        const runtime = RUNTIME.find((each) => name === each || name.startsWith(`${each}/`));
        if (runtime) {
          // An app gets it only if it is a dependency, which it is once something shipped imports it.
          if (shipped.has(file)) expect(manifest.dependencies, file).toHaveProperty([runtime]);
        } else if (!editor.test(name)) expect(name, file).toMatch(allowed);
        else expect(manifest.peerDependencies, `${file}: ${name}`).toHaveProperty([name]);
      }
    }
  });

  /** Every file an entry brings in, however deep. */
  const reached = (file: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, from = ''] of read(file).matchAll(/from '(\.[^']*)'/g)) {
      if (from.endsWith('.css')) continue;
      const target = path.join(path.dirname(file), from);
      const forms = [`${target}.ts`, `${target}.tsx`, path.join(target, 'index.ts')];
      const found = sources.find((source) => forms.includes(source));
      expect(found, `${file}: ${from}`).toBeDefined();
      reached(found as string, seen);
    }
    return seen;
  };

  it('keeps the editor’s packages out of the entries that need none of them', () => {
    for (const entry of ['index.ts', 'map.ts', 'text.ts']) {
      for (const file of reached(path.join('packages/ui/src', entry))) {
        expect(
          packages(file).filter((name) => editor.test(name)),
          `${entry}: ${file}`,
        ).toEqual([]);
      }
    }
    // And the check does reach them, so the test above would see them.
    const check = [...reached('packages/ui/src/markdown.ts')].flatMap(packages);
    expect(check.some((name) => editor.test(name))).toBe(true);
  });
});

describe('a file that needs a browser', () => {
  /** Hooks a Server Component may not call, and a handler written in place, which cannot be sent to one. */
  const HOOK =
    /\b(createContext|use(State|Effect|Ref|Context|Reducer|LayoutEffect|SyncExternalStore|ImperativeHandle|Transition|ActionState|Optimistic|FormStatus|EffectEvent))\b/;
  const HANDLER = /\bon[A-Z]\w*=\{\s*(\(|\w+ =>|async\b)/;
  const needs = (source: string) => {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    return !/^\s*['"]use client['"]/.test(code) && (HOOK.test(code) || HANDLER.test(code));
  };

  it('says so, since the package is published file by file', () => {
    expect(sources.filter((file) => needs(read(file)))).toEqual([]);
  });

  it('is known by its hooks and its handlers', () => {
    expect(needs(`import { useState } from 'react';`)).toBe(true);
    expect(needs('<button onClick={() => go()} />')).toBe(true);
    expect(needs(`'use client';\nimport { useState } from 'react';`)).toBe(false);
    expect(needs('<button onClick={onClick} />')).toBe(false);
  });
});

describe('the one breakpoint', () => {
  it('is the constant the specification names', () => {
    expect(read('packages/ui/src/hooks/useIsMobile.ts')).toContain('MOBILE_BREAKPOINT_PX = 768');
    expect(spec).toContain('`768px`');
  });

  it('has no exception: every component uses the one breakpoint', () => {
    const styles = files('packages/ui/src/components').filter((file) =>
      file.endsWith('.module.css'),
    );
    expect(styles.length).toBeGreaterThan(50);
    const others = styles.flatMap((file) =>
      [...read(file).matchAll(/@media[^{]*\((?:max|min)-width:\s*([0-9.]+)(?:px|rem|em)\)/g)]
        .filter((match) => match[1] !== '768')
        .map((match) => `${path.basename(file, '.module.css')} ${String(match[1])}`),
    );
    expect(others).toEqual([]);
  });
});

describe('the guide', () => {
  it('sends a reader here for what is binding, and promises nothing this does not', () => {
    const guide = read('docs/design-system.md');
    expect(guide).toContain('specs/design-system.md');
    expect(guide).not.toMatch(/breaking changes require a major bump/);
    expect(guide).not.toMatch(/React 18\+/);
    expect(guide).not.toMatch(/SovereignUIRoot/);
  });
});
