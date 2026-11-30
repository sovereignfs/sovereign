/**
 * A Markdown text read into the editor's document, keeping how each thing was written: markers, fences, padding, the lines between
 * blocks and characters spelled another way. What the editor does not model is kept as written and reported.
 */
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { schema } from './schema';
import { readTree, type MdNode } from './tree';

export type UnsupportedReason = 'html' | 'footnote' | 'reference' | 'unsupported';

export interface Unsupported {
  readonly reason: UnsupportedReason;
  /** The line it begins on, from 1. */
  readonly line: number;
}

export interface ParsedMarkdown {
  readonly doc: PMNode;
  readonly unsupported: readonly Unsupported[];
}

interface Context {
  readonly source: string;
  /** Takes off a continuation line what the containers around a node put before it. */
  readonly strip: (line: string) => string;
  readonly unsupported: Unsupported[];
}

const startOf = (node: MdNode) => node.position?.start.offset ?? 0;
const endOf = (node: MdNode) => node.position?.end.offset ?? 0;

/** A node's source, a line at a time, without what its containers put before each. */
function sourceLines(context: Context, from: number, to: number): string[] {
  return context.source
    .slice(from, to)
    .split('\n')
    .map((line, index) => (index === 0 ? line : context.strip(line)));
}

const linesOf = (context: Context, node: MdNode) =>
  sourceLines(context, startOf(node), endOf(node));

/** Where a block's own text ends: the space after it belongs to what lies between blocks. */
function blockEnd(context: Context, node: MdNode): number {
  // A list or a quote can be counted as reaching over the empty (quoted) lines after it: it ends where its last block does.
  if (node.type === 'list' || node.type === 'listItem' || node.type === 'blockquote') {
    const last = node.children?.[node.children.length - 1];
    if (last) return blockEnd(context, last);
  }
  // A fence left open takes every line to the end, empty ones too, but for the last line break.
  if (node.type === 'code') return endOf(node) - (context.source[endOf(node) - 1] === '\n' ? 1 : 0);
  const own = context.source.slice(startOf(node), endOf(node));
  // The space after an empty item's marker is the item's.
  const empty = node.type === 'listItem' && !node.children?.length;
  return startOf(node) + (empty ? own.replace(/\n+$/, '') : own.trimEnd()).length;
}

const ESCAPABLE = /[!-/:-@[-`{-~]/;
const REFERENCE = /&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/y;
const decoded = new Map<string, string>();

/** What a character reference stands for, asked of the parser itself. */
function decode(reference: string): string {
  let value = decoded.get(reference);
  if (value === undefined) {
    value = readTree(reference).children?.[0]?.children?.[0]?.value ?? reference;
    if (decoded.size > 500) decoded.clear();
    decoded.set(reference, value);
  }
  return value;
}

type Piece =
  | { readonly kind: 'text'; readonly value: string; readonly raw?: string }
  | { readonly kind: 'break'; readonly raw: string };

/**
 * A text's value laid against its source: the stretches that read as themselves, the characters spelled another way, and the line
 * breaks with the space around them. Nothing, where the two cannot be laid together.
 */
function align(value: string, raw: string): Piece[] | undefined {
  const pieces: Piece[] = [];
  let plain = '';
  const push = (piece: Piece) => {
    if (plain) pieces.push({ kind: 'text', value: plain });
    plain = '';
    pieces.push(piece);
  };
  let i = 0;
  for (let j = 0; j < value.length;) {
    const char = value[j] as string;
    if (char === '\n') {
      let end = i;
      while (raw[end] === ' ' || raw[end] === '\t') end++;
      if (raw[end] !== '\n') return undefined;
      end++;
      while (raw[end] === ' ' || raw[end] === '\t') end++;
      push({ kind: 'break', raw: raw.slice(i, end) });
      i = end;
      j++;
      continue;
    }
    if (raw[i] === '\\' && raw[i + 1] === char && ESCAPABLE.test(char)) {
      push({ kind: 'text', value: char, raw: raw.slice(i, i + 2) });
      i += 2;
      j++;
      continue;
    }
    if (raw[i] === '&') {
      REFERENCE.lastIndex = i;
      const reference = REFERENCE.exec(raw)?.[0];
      if (reference) {
        const stands = decode(reference);
        if (stands !== reference && value.startsWith(stands, j)) {
          push({ kind: 'text', value: stands, raw: reference });
          i += reference.length;
          j += stands.length;
          continue;
        }
      }
    }
    if (raw[i] !== char) return undefined;
    plain += char;
    i++;
    j++;
  }
  if (plain) pieces.push({ kind: 'text', value: plain });
  return pieces;
}

function textNodes(context: Context, node: MdNode, marks: readonly Mark[]): PMNode[] {
  const value = node.value ?? '';
  const aligned = node.position ? align(value, linesOf(context, node).join('\n')) : undefined;
  const pieces: Piece[] =
    aligned ??
    value
      .split('\n')
      .flatMap((text, index): Piece[] => [
        ...(index ? [{ kind: 'break' as const, raw: '\n' }] : []),
        { kind: 'text', value: text },
      ]);
  const out: PMNode[] = [];
  for (const piece of pieces) {
    if (piece.kind === 'break') {
      out.push(schema.node('soft_break', { raw: piece.raw }, undefined, marks));
    } else if (piece.value) {
      const own = piece.raw
        ? schema.mark('source', { raw: piece.raw, value: piece.value }).addToSet(marks)
        : marks;
      out.push(schema.text(piece.value, own));
    }
  }
  return out;
}

const MARKS: Readonly<Record<string, 'em' | 'strong' | 'strike'>> = {
  emphasis: 'em',
  strong: 'strong',
  delete: 'strike',
};

function inline(
  context: Context,
  nodes: readonly MdNode[],
  marks: readonly Mark[] = [],
  depth = 0,
): PMNode[] {
  return nodes.flatMap((node): PMNode[] => {
    const raw = () => linesOf(context, node).join('\n');
    const kept = (kind: UnsupportedReason) => {
      context.unsupported.push({ reason: kind, line: node.position?.start.line ?? 1 });
      return [schema.node('raw_inline', { raw: raw(), kind }, undefined, marks)];
    };
    const mark = MARKS[node.type];
    if (mark) {
      const written = raw();
      const marker =
        mark === 'em'
          ? written.slice(0, 1)
          : mark === 'strong'
            ? written.slice(0, 2)
            : written.startsWith('~~')
              ? '~~'
              : '~';
      const set = schema.mark(mark, { marker, depth }).addToSet(marks);
      return inline(context, node.children ?? [], set, depth + 1);
    }
    switch (node.type) {
      case 'text':
        return textNodes(context, node, marks);
      case 'inlineCode': {
        const written = raw();
        let ticks = 0;
        while (written[ticks] === '`') ticks++;
        const inside = written.slice(ticks, written.length - ticks);
        const value = node.value ?? '';
        const padded = inside.length === value.length + 2 && inside === ` ${value} `;
        if (!value) return kept('unsupported');
        const set = schema.mark('code', { ticks, padded }).addToSet(marks);
        return [schema.text(value, set)];
      }
      case 'link': {
        const written = raw();
        const form = written.startsWith('<')
          ? 'autolink'
          : written.startsWith('[')
            ? 'inline'
            : 'literal';
        const children = node.children ?? [];
        const last = children[children.length - 1];
        const tail =
          form !== 'inline'
            ? null
            : sourceLines(context, last ? endOf(last) : startOf(node) + 1, endOf(node)).join('\n');
        const title = node.title ?? null;
        const link = schema.mark('link', {
          href: node.url ?? '',
          title,
          form,
          tail,
          wasHref: node.url ?? '',
          wasTitle: title,
          depth,
        });
        if (children.length === 0) return kept('unsupported');
        return inline(context, children, link.addToSet(marks), depth + 1);
      }
      case 'image': {
        const written = raw();
        const split = written.lastIndexOf('](');
        const title = node.title ?? null;
        const alt = node.alt ?? '';
        const src = node.url ?? '';
        return [
          schema.node(
            'image',
            {
              src,
              alt,
              title,
              label: split > 1 ? written.slice(2, split) : null,
              tail: split > 1 ? written.slice(split) : null,
              wasSrc: src,
              wasTitle: title,
              wasAlt: alt,
            },
            undefined,
            marks,
          ),
        ];
      }
      case 'break': {
        const markup = raw().split('\n')[0] ?? '';
        return [schema.node('hard_break', { markup }, undefined, marks)];
      }
      case 'html':
        return kept('html');
      case 'footnoteReference':
        return kept('footnote');
      case 'linkReference':
      case 'imageReference':
        return kept('reference');
      default:
        return kept('unsupported');
    }
  });
}

/** The cells of a table's row as written, and whether it begins and ends with a pipe. */
function splitRow(line: string): { cells: string[]; leading: boolean; trailing: boolean } {
  const parts: string[] = [];
  let part = '';
  for (let i = 0; i < line.length; i++) {
    const char = line[i] as string;
    if (char === '\\') {
      part += char + (line[i + 1] ?? '');
      i++;
    } else if (char === '|') {
      parts.push(part);
      part = '';
    } else part += char;
  }
  parts.push(part);
  const leading = parts.length > 1 && (parts[0] as string).trim() === '';
  const trailing = parts.length > 1 && (parts[parts.length - 1] as string).trim() === '';
  return {
    cells: parts.slice(leading ? 1 : 0, trailing ? -1 : parts.length),
    leading,
    trailing,
  };
}

/** The space either side of a cell's text; an empty cell's is all on the left. */
function padding(cell: string): [string, string] {
  if (cell.trim() === '') return [cell, ''];
  return [cell.slice(0, cell.length - cell.trimStart().length), cell.slice(cell.trimEnd().length)];
}

/** A cell's space as written. After a row's last cell with no pipe to end it, space is the row's end. */
function cellPadding(
  row: ReturnType<typeof splitRow> | undefined,
  column: number,
): [string, string] {
  const [left, right] = padding(row?.cells[column] ?? '  ');
  const open = !row?.trailing && column === (row?.cells.length ?? 0) - 1;
  return [left, open ? '' : right];
}

const rowEnd = (line = '') => line.slice(line.trimEnd().length);

function table(context: Context, node: MdNode, place: object): PMNode {
  const lines = linesOf(context, node);
  // Space after the table's last line lies between blocks.
  const delimiter = lines.length > 2 ? (lines[1] ?? '') : (lines[1] ?? '').trimEnd();
  const header = splitRow(lines[0] ?? '');
  const written = [header, ...lines.slice(2).map(splitRow)];
  const rows = node.children ?? [];
  const widths = [splitRow(delimiter).cells, ...written.map((row) => row.cells)];
  const columns = header.cells.length;
  const aligned =
    rows.length > 1 &&
    Array.from({ length: columns }, (_, column) =>
      widths.every((cells) => cells[column]?.length === widths[0]?.[column]?.length),
    ).every(Boolean);
  // The table commands need a rectangle, and would change any other table by themselves.
  if (rows.some((row) => (row.children?.length ?? 0) !== columns)) {
    context.unsupported.push({ reason: 'unsupported', line: node.position?.start.line ?? 1 });
  }
  return schema.node(
    'table',
    { ...place, delimiter, leading: header.leading, trailing: header.trailing, aligned },
    rows.map((row, index) =>
      schema.node(
        'table_row',
        // Space at the row's end, unless it is the table's last line, whose end lies between blocks.
        { after: index === rows.length - 1 && index > 0 ? '' : rowEnd(lines[index && index + 1]) },
        (row.children ?? []).map((cell, column) =>
          schema.node(
            index === 0 ? 'table_header' : 'table_cell',
            {
              align: node.align?.[column] ?? null,
              pad: cellPadding(written[index], column),
            },
            inline(context, cell.children ?? []),
          ),
        ),
      ),
    ),
  );
}

const FENCE = /^(`{3,}|~{3,})(.*)$/;
const CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const MARKER = /^([-*+]|\d{1,9}[.)])([ \t]*)/;

function list(context: Context, node: MdNode, place: object): PMNode {
  const items = node.children ?? [];
  const markers = items.map((item) => MARKER.exec(linesOf(context, item)[0] ?? ''));
  const first = markers[0]?.[1] ?? (node.ordered ? '1.' : '-');
  const built: PMNode[] = [];
  items.forEach((item, index) => {
    const lines = linesOf(context, item);
    const marker = markers[index]?.[1] ?? first;
    const spacing = markers[index]?.[2] ?? ' ';
    const rest = (lines[0] ?? '').slice(marker.length + spacing.length);
    const task = typeof item.checked === 'boolean' ? /^\[([ xX])\]([ \t]*)/.exec(rest) : null;
    // Where the item's own text begins, which its later lines are indented to.
    const column =
      marker.length + (spacing.length >= 1 && spacing.length <= 4 && rest ? spacing.length : 1);
    const indent = ' '.repeat(column);
    const inner: Context = {
      ...context,
      strip: (line) => {
        const outer = context.strip(line);
        return outer.startsWith(indent) ? outer.slice(column) : outer.trimStart();
      },
    };
    const previous = items[index - 1];
    const gap = previous
      ? context.source.slice(blockEnd(context, previous), startOf(item)).split('\n').length - 1
      : null;
    const children = blocks(inner, item.children ?? []);
    built.push(
      schema.node(
        'list_item',
        {
          gap,
          spacing,
          checked: typeof item.checked === 'boolean' ? item.checked : null,
          check: task?.[1] ?? null,
          checkSpacing: task?.[2] ?? ' ',
        },
        children.length > 0 ? children : [schema.node('paragraph')],
      ),
    );
  });
  // Loose, as a page shows it, if an empty line parts two items or two blocks of one.
  const tight = !node.spread && !items.some((item) => item.spread);
  if (!node.ordered) {
    return schema.node('bullet_list', { ...place, marker: first, tight }, built);
  }
  const numbers = markers.map((found) => Number.parseInt(found?.[1] ?? '', 10));
  const numbering = numbers.length > 1 && numbers.every((n) => n === numbers[0]) ? 'one' : 'up';
  return schema.node(
    'ordered_list',
    { ...place, start: node.start ?? 1, delimiter: first.slice(-1), numbering, tight },
    built,
  );
}

function quote(context: Context, node: MdNode, place: object): PMNode {
  const lines = linesOf(context, node);
  const bare = lines.some((line) => /^ {0,3}>(?![ \t]|$)/.test(line));
  const empty = lines.find((line) => /^ {0,3}>[ \t]*$/.test(line));
  const inner: Context = {
    ...context,
    strip: (line) => context.strip(line).replace(/^ {0,3}>[ \t]?/, ''),
  };
  const children = blocks(inner, node.children ?? []);
  return schema.node(
    'blockquote',
    { ...place, bare, blank: empty?.trimStart() ?? '>' },
    children.length > 0 ? children : [schema.node('paragraph')],
  );
}

/** Blocks whose every line carries the space they were set in by; of the others, only the first does. */
const SET_IN_WHOLE = new Set([
  'list',
  'code',
  'blockquote',
  'table',
  'html',
  'definition',
  'footnoteDefinition',
]);

function block(outside: Context, node: MdNode, place: { gap: unknown; indent: string }): PMNode {
  const { indent } = place;
  const context: Context =
    indent && SET_IN_WHOLE.has(node.type)
      ? {
          ...outside,
          strip: (line) => {
            const rest = outside.strip(line);
            return rest.startsWith(indent) ? rest.slice(indent.length) : rest;
          },
        }
      : outside;
  const lines = () => linesOf(context, node);
  switch (node.type) {
    case 'paragraph':
      return schema.node('paragraph', place, inline(context, node.children ?? []));
    case 'heading': {
      const written = lines();
      const first = written[0] ?? '';
      const level = node.depth ?? 1;
      const children = node.children ?? [];
      const content = inline(context, children);
      const hashes = /^#{1,6}/.exec(first)?.[0];
      if (!hashes) {
        // Without the space after it, which lies between blocks.
        const underline = written[written.length - 1]?.trimEnd() ?? null;
        return schema.node('heading', { ...place, level, underline }, content);
      }
      const after = first.slice(hashes.length);
      const hashGap = after.slice(0, after.length - after.trimStart().length);
      const last = children[children.length - 1];
      const closing = (
        last ? context.source.slice(endOf(last), endOf(node)) : after.slice(hashGap.length)
      ).trimEnd();
      return schema.node('heading', { ...place, level, hashGap, closing }, content);
    }
    case 'thematicBreak':
      return schema.node('horizontal_rule', { ...place, markup: lines()[0]?.trimEnd() ?? null });
    case 'code': {
      const written = lines();
      const text = node.value ? [schema.text(node.value)] : [];
      const fence = FENCE.exec(written[0] ?? '');
      if (!fence) return schema.node('code_block', { ...place, indented: true }, text);
      const marks = fence[1] as string;
      const end = written.length > 1 ? CLOSE.exec(written[written.length - 1] ?? '')?.[1] : null;
      const closed = !!end && end[0] === marks[0] && end.length >= marks.length;
      return schema.node(
        'code_block',
        {
          ...place,
          fence: marks,
          info: fence[2] ?? '',
          close: closed ? (written[written.length - 1] ?? null) : null,
          open: !closed,
        },
        text,
      );
    }
    case 'blockquote':
      return quote(context, node, place);
    case 'list':
      return list(context, node, place);
    case 'table':
      return table(context, node, place);
    default: {
      const kind: UnsupportedReason =
        node.type === 'html'
          ? 'html'
          : node.type === 'definition'
            ? 'reference'
            : node.type === 'footnoteDefinition'
              ? 'footnote'
              : 'unsupported';
      context.unsupported.push({ reason: kind, line: node.position?.start.line ?? 1 });
      return schema.node('raw_block', { ...place, raw: lines().join('\n'), kind });
    }
  }
}

/** The blocks inside a container: their gap is the count of line breaks before them. */
function blocks(context: Context, nodes: readonly MdNode[]): PMNode[] {
  return nodes.map((node, index) => {
    const previous = nodes[index - 1];
    if (!previous) return block(context, node, { gap: null, indent: '' });
    const between = context.source.slice(blockEnd(context, previous), startOf(node));
    const lineStart = context.source.lastIndexOf('\n', startOf(node) - 1) + 1;
    const before = context.strip(context.source.slice(lineStart, startOf(node)));
    return block(context, node, {
      gap: between.split('\n').length - 1,
      indent: before.trim() === '' ? before : '',
    });
  });
}

/** The blocks that are as a text said them: no one has changed them since. */
export const asRead = new WeakSet<PMNode>();

/** Reads a text whose line breaks are `\n`. */
export function parseMarkdown(source: string): ParsedMarkdown {
  const context: Context = { source, strip: (line) => line, unsupported: [] };
  const nodes = readTree(source).children ?? [];
  let lead = source;
  let end = 0;
  const built = nodes.map((node, index) => {
    const lineStart = source.lastIndexOf('\n', startOf(node) - 1) + 1;
    if (index === 0) lead = source.slice(0, lineStart);
    const gap = index === 0 ? null : source.slice(end, lineStart);
    end = blockEnd(context, node);
    return block(context, node, { gap, indent: source.slice(lineStart, startOf(node)) });
  });
  for (const node of built) asRead.add(node);
  const doc =
    built.length > 0
      ? schema.node('doc', { lead, tail: source.slice(end) }, built)
      : // A text with nothing in it: what is written into it ends with a line break.
        schema.node('doc', { lead: source, tail: '\n' }, [schema.node('paragraph')]);
  return { doc, unsupported: context.unsupported };
}
