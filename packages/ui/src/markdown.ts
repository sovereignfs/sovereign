/**
 * `@sovereignfs/ui/markdown`: whether `MarkdownEditor`'s rich view can hold a text without changing it, in an entry of its own
 * with no React and no `'use client'`, so that a server component, a route or a job can ask. It needs the editor's `mdast`
 * packages and `prosemirror-model`, optional peers of this package.
 */
export { checkMarkdownRoundTrip, describeMarkdownIssue } from './markdown/check';
export type { MarkdownIssue, MarkdownIssueReason, MarkdownRoundTrip } from './markdown/check';
