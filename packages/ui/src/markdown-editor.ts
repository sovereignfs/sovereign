/**
 * `@sovereignfs/ui/markdown-editor`: the rich Markdown editor, in an entry of its own so that an app with no editor carries none
 * of ProseMirror and `micromark`, optional peer dependencies of this package.
 */
export { MarkdownEditor } from './components/MarkdownEditor/MarkdownEditor';
export type {
  ImageSource,
  MarkdownEditorProps,
  MarkdownEditorView,
} from './components/MarkdownEditor/MarkdownEditor';
export { checkMarkdownRoundTrip, describeMarkdownIssue } from './markdown/check';
export type { MarkdownIssue, MarkdownIssueReason, MarkdownRoundTrip } from './markdown/check';
