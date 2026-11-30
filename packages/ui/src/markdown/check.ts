/**
 * Whether the rich editor can hold a text without changing it: the text is read into the editor's document and written back, and
 * only a text that comes back byte for byte may be edited there. Pure: no React, no browser, so a server can ask too.
 */
import type { Node as PMNode } from 'prosemirror-model';
import { diffSequences } from '../text/diff';
import { splitLines, type LineEnding } from '../text/lines';
import { parseMarkdown, type UnsupportedReason } from './parse';
import { schema } from './schema';
import { serializeMarkdown } from './serialize';

/**
 * - `html`, `footnote`, `reference`: raw HTML, a footnote, or a reference-style link or definition, which the rich view does not
 *   edit;
 * - `line-endings`: line breaks of more than one kind;
 * - `formatting`: something written in a way the rich view would rewrite;
 * - `unsupported`: anything else it cannot hold, such as a table whose rows differ in length.
 */
export type MarkdownIssueReason = UnsupportedReason | 'line-endings' | 'formatting';

export interface MarkdownIssue {
  readonly reason: MarkdownIssueReason;
  /** The line of the text it is on, from 1. */
  readonly line: number;
  /** For `formatting`: what the text has there, and what would be written instead. */
  readonly found?: string;
  readonly written?: string;
}

export interface MarkdownRoundTrip {
  /** The rich view may edit the text: it is written back exactly as it is. */
  readonly editable: boolean;
  /** Why not, in the order of the text. Empty when it may. */
  readonly issues: readonly MarkdownIssue[];
}

/** What a text's bytes have that its document does not: given back when the document is written. */
export interface MarkdownFormat {
  readonly mark: boolean;
  readonly ending: Exclude<LineEnding, ''>;
}

export interface OpenedMarkdown extends MarkdownRoundTrip {
  readonly doc: PMNode;
  readonly format: MarkdownFormat;
}

const BOM = '\uFEFF';
const MOST_ISSUES = 20;

/**
 * Reads a text for the editor, and says whether it may be edited there. It does not throw: a text that reading fails on, such as
 * one nested deeper than it can follow, is one the rich view cannot hold, shown as it is.
 */
export function openMarkdown(text: string): OpenedMarkdown {
  try {
    return readAndCheck(text);
  } catch {
    return {
      doc: schema.node('doc', null, schema.node('code_block', null, text ? schema.text(text) : [])),
      format: { mark: false, ending: '\n' },
      editable: false,
      issues: [{ reason: 'unsupported', line: 1 }],
    };
  }
}

function readAndCheck(text: string): OpenedMarkdown {
  const mark = text.startsWith(BOM);
  const body = mark ? text.slice(1) : text;
  const lines = splitLines(body);
  const ending = lines.find((line) => line.ending !== '')?.ending || '\n';
  const issues: MarkdownIssue[] = [];
  const other = lines.findIndex((line) => line.ending !== '' && line.ending !== ending);
  if (other !== -1) issues.push({ reason: 'line-endings', line: other + 1 });
  const source = body.replace(/\r\n?/g, '\n');
  const { doc, unsupported } = parseMarkdown(source);
  for (const { reason, line } of unsupported) {
    if (!issues.some((issue) => issue.reason === reason && issue.line === line)) {
      issues.push({ reason, line });
    }
  }
  // The serialiser keeps two control characters for itself.
  const found = ['\u0001', '\u0002'].map((mark) => source.indexOf(mark)).filter((at) => at >= 0);
  const control = found.length > 0 ? Math.min(...found) : -1;
  if (control !== -1) {
    issues.push({ reason: 'unsupported', line: source.slice(0, control).split('\n').length });
  }
  if (unsupported.length === 0 && control === -1) {
    const back = serializeMarkdown(doc);
    if (back !== source) {
      const before = source.split('\n');
      const after = back.split('\n');
      for (const run of diffSequences(before, after)) {
        if (run.equal) continue;
        issues.push({
          reason: 'formatting',
          line: Math.min(run.aStart + 1, before.length),
          found: before.slice(run.aStart, run.aEnd).join('\n'),
          written: after.slice(run.bStart, run.bEnd).join('\n'),
        });
      }
    }
  }
  issues.sort((a, b) => a.line - b.line);
  return {
    doc,
    format: { mark, ending },
    editable: issues.length === 0,
    issues: issues.slice(0, MOST_ISSUES),
  };
}

/** A document as the text of a file in the given format. */
export function writeMarkdown(doc: PMNode, { mark, ending }: MarkdownFormat): string {
  const text = serializeMarkdown(doc);
  return (mark ? BOM : '') + (ending === '\n' ? text : text.replace(/\n/g, ending));
}

/**
 * Whether the rich editor can hold `text` without changing a byte of it, and if not, why: the check `MarkdownEditor` makes
 * before it lets a text be edited in its rich view.
 */
export function checkMarkdownRoundTrip(text: string): MarkdownRoundTrip {
  const { editable, issues } = openMarkdown(text);
  return { editable, issues };
}

const REASONS: Readonly<Record<MarkdownIssueReason, string>> = {
  html: 'Raw HTML',
  footnote: 'A footnote',
  reference: 'A reference-style link or its definition',
  'line-endings': 'Line breaks of more than one kind',
  formatting: 'Formatting that would be rewritten',
  unsupported: 'Something the rich view cannot hold',
};

/** An issue in words, such as `Line 4: Raw HTML.` */
export function describeMarkdownIssue(issue: MarkdownIssue): string {
  return `Line ${issue.line}: ${REASONS[issue.reason]}.`;
}
