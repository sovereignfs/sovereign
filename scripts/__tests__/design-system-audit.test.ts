/**
 * Holds the design system to the rules of `docs/specs/design-system.md` §6 that can be read from its files, and only lets the list
 * of what it still falls short of get shorter. A gap that is not listed fails (a new component must meet the rules), and so does a
 * listed one that has been closed (so the list says what is true). The checks are in `scripts/lib/design-system-audit.ts`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  breakpointGaps,
  fixedColourGaps,
  focusGaps,
  heightGaps,
  hoverGaps,
  motionGaps,
  rulesOf,
  speedGaps,
  storyGaps,
  testGaps,
  type Gap,
} from '../lib/design-system-audit';

const root = fileURLToPath(new URL('../..', import.meta.url));
const src = path.join(root, 'packages/ui/src');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const file = path.join(dir, entry);
    return statSync(file).isDirectory() ? walk(file) : [file];
  });
const files = walk(src).map((file) => file.split(path.sep).join('/'));
const components = readdirSync(path.join(src, 'components'))
  .filter((name) => statSync(path.join(src, 'components', name)).isDirectory())
  .sort();
const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/**
 * What the package falls short of and has a reason to. Nothing is added without one, written here, why a component cannot meet
 * the rule; and a line goes when its gap does.
 */
const EXCEPTIONS: Readonly<Record<string, string>> = {
  'reduced-motion:Table': 'The fade at its end follows the scrolling, and moves nothing by itself.',
  'fixed-colour:Barcode': 'Black on white in every theme: a scanner reads contrast.',
  'fixed-colour:QrCode': 'Black on white in every theme: a scanner reads contrast.',
  'fixed-colour:components.css':
    '`Toggle`’s, and nothing else’s: the knob of a switch that is off, on a grey that is dark enough in both themes.',
};

/** What the components from shadcn/ui are drawn with (RFC 0013): one stylesheet, held to the same rules. */
const compiledGaps = (): Gap[] => {
  const css = read(path.join(src, 'tokens/components.css'));
  return [hoverGaps, motionGaps, breakpointGaps, speedGaps, fixedColourGaps].flatMap((check) =>
    check('components.css', css),
  );
};

/**
 * The files that say how a component is drawn, beside its own: what it takes from `lib`, or from a `look` or `variants` of its own or of a
 * component it looks like, and what those take in turn. Another component it uses answers for itself.
 */
function lookOf(file: string, found = new Set<string>()): Set<string> {
  for (const [, from = ''] of read(file).matchAll(/from '(\.[^']*\/[a-z][\w-]*)'/g)) {
    const next = path.join(path.dirname(file), `${from}.ts`);
    if (found.has(next) || !existsSync(next)) continue;
    found.add(next);
    lookOf(next, found);
  }
  return found;
}

const gaps = (): Gap[] => [
  ...components.flatMap((name) => {
    const dir = path.join(src, 'components', name);
    const css = read(path.join(dir, `${name}.module.css`));
    const tsx = read(path.join(dir, `${name}.tsx`));
    const drawn = [...lookOf(path.join(dir, `${name}.tsx`))].map(read);
    return [
      ...hoverGaps(name, css),
      ...motionGaps(name, css),
      ...breakpointGaps(name, css),
      ...focusGaps(name, [tsx, ...drawn].join('\n'), css),
      ...speedGaps(name, css),
      ...fixedColourGaps(name, css),
      ...heightGaps(name, css),
    ];
  }),
  ...compiledGaps(),
  ...storyGaps(components, files),
  ...testGaps(components, files),
];
const key = (gap: Gap) => `${gap.rule}:${gap.subject}`;

describe('the design system meets the rules it can be checked against', () => {
  it('finds the components it is meant to check', () => {
    expect(components.length).toBeGreaterThan(90);
  });

  it('has no gap that is not known, and lists none that has been closed', () => {
    const found = [...new Set(gaps().map(key))].sort();
    expect(found).toEqual(Object.keys(EXCEPTIONS).sort());
  });

  it('reads a stylesheet’s rules the way the checks assume', () => {
    const css = `.a { color: red } @media (hover: hover) { .a:hover { color: blue } } .b:hover { color: green } @keyframes spin { from { opacity: 0 } to { opacity: 1 } }`;
    expect(rulesOf(css).map((rule) => rule.selector)).toEqual([
      '.a',
      '.a:hover',
      '.b:hover',
      '@keyframes spin',
    ]);
    expect(hoverGaps('X', css).map((gap) => gap.detail)).toEqual(['.b:hover']);
    expect(motionGaps('X', css)).toHaveLength(1);
    expect(
      motionGaps('X', `${css} @media (prefers-reduced-motion: reduce) { .a { animation: none } }`),
    ).toEqual([]);
    expect(
      breakpointGaps(
        'X',
        '@media (max-width: 640px) { .a { x: y } } @media (max-width: 768px) { .a { x: y } }',
      ),
    ).toHaveLength(1);
  });
  it('finds what makes controls uneven, or vanish in one theme', () => {
    expect(speedGaps('X', '.a { transition: color 0.15s ease }')).toHaveLength(1);
    expect(speedGaps('X', '.a { transition: color var(--sv-motion-duration-fast) ease }')).toEqual(
      [],
    );
    expect(fixedColourGaps('X', '.a { color: var(--sv-white) }')).toHaveLength(1);
    expect(fixedColourGaps('X', '.a { color: var(--sv-color-text-on-accent) }')).toEqual([]);
    expect(heightGaps('X', '.input { height: 36px }')).toHaveLength(1);
    expect(heightGaps('X', '.input { height: var(--sv-control-height-md) }')).toEqual([]);
  });

  it('has one fixed colour among the compiled classes, the knob’s', () => {
    const fixed = compiledGaps().filter((gap) => gap.rule === 'fixed-colour');
    expect(fixed.map((gap) => gap.detail)).toEqual(['.ui\\:bg-\\[var\\(--sv-white\\)\\]']);
  });

  it('gives every native control the typeface, which a browser would not', () => {
    const fonts = rulesOf(read(path.join(src, 'tokens/fonts.css')));
    const rule = fonts.find((each) => each.selector === ':where(button, input, select, textarea)');
    expect(rule?.declarations).toContain('font-family: var(--sv-font-family)');
  });
});
