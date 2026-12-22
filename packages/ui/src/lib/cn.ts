/**
 * Joins class names. Two of ours that set the same thing on one element are a mistake, since the stylesheet's order would decide between
 * them and not the string's: every test that draws a component fails on it (`src/__tests__/checked-cn.ts`), and a page downloads nothing
 * that sorts it out.
 */
export const cn = (...names: (string | false | null | undefined)[]): string =>
  names.filter(Boolean).join(' ');
