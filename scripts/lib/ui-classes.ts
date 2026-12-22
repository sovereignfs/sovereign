/** Reads the design system's Tailwind classes (RFC 0013) from its source, and says which break its rules. */

/** Every class with our prefix that is written in a string of `source`, comments left out. */
export function classesIn(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...new Set([...code.matchAll(/(?<![\w-])ui:[^\s'"`]+/g)].map(([name]) => name))];
}

/** A class name as a stylesheet writes it in a selector. */
const escaped = (name: string) => `.${name.replace(/[^\w-]/g, (character) => `\\${character}`)}`;

/** `ui:group/name` and `ui:peer` name an element for others to look at, and have no rule of their own. */
const MARKER = /^ui:(group|peer)(\/[\w-]+)?$/;

/** What is wrong with the classes of a file, given the compiled stylesheet. */
export function classProblems(source: string, stylesheet: string): string[] {
  const problems: string[] = [];
  if (/(?<![\w-])(ui:)?dark:[a-z]/.test(source)) {
    problems.push('`dark:` is not used: the tokens change with the theme');
  }
  for (const name of classesIn(source)) {
    if (MARKER.test(name)) continue;
    if (/\[(#|rgb|hsl|oklch|oklab|color-mix|white|black)/.test(name)) {
      problems.push(`${name} is a colour of its own, not a token`);
    } else if (/(^|:)(min-)?h-(8|9|10|11|\[(3\d|4[0-4])px\])$/.test(name)) {
      problems.push(`${name} is a control's height as a number: h-control-sm, -md or -lg`);
    } else if (!stylesheet.includes(escaped(name))) {
      problems.push(`${name} has no rule: a misspelling, or something the theme does not give`);
    }
  }
  return problems;
}

/** The class selectors of a stylesheet that do not carry our prefix, and so would reach an app's own elements. */
export function unprefixed(stylesheet: string): string[] {
  return [...stylesheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^\s*(\.[^\s{,]+)[^{]*\{/gm)]
    .map(([, selector = '']) => selector)
    .filter((selector) => !selector.startsWith('.ui\\:'));
}
