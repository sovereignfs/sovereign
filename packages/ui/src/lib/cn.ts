import { createCn } from 'cn/engine';
import tables from './cn-tables';

/**
 * Joins class names, and of two of ours that set the same thing keeps the last, so a component can be given a class that
 * overrides its own. It knows only the classes this package uses: an app's `className` passes through as it is.
 * The table is written by `pnpm generate:ui-styles`.
 */
export const cn = createCn(tables);
