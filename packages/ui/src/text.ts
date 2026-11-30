/**
 * `@sovereignfs/ui/text`: comparing and merging text, in an entry of its own with no React and no `'use client'`, so that a
 * server component, a route or a job can call it as well as a page.
 */
export { diffLines, diffWords } from './text/compare';
export type { LineChange, WordChange } from './text/compare';
export { joinLines, splitLines } from './text/lines';
export type { LineEnding, TextLine } from './text/lines';
export { mergeText, resolveMerge } from './text/merge';
export type {
  MergeChoice,
  MergePart,
  MergePartKind,
  MergeResolution,
  TextMerge,
} from './text/merge';
