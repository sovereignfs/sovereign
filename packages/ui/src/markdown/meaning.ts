/**
 * What a part of a document says, however it is written: two parts with the same meaning make the same page. The serialiser checks
 * each block it writes against it, so that no choice of how to write a thing can change what is read back.
 */
import type { Mark, Node as PMNode } from 'prosemirror-model';

/** The attributes of each node that are part of what it says; the others are how it was written. */
const SAID: Readonly<Record<string, readonly string[]>> = {
  heading: ['level'],
  ordered_list: ['start'],
  list_item: ['checked'],
  image: ['src', 'alt', 'title'],
  raw_block: ['raw'],
  raw_inline: ['raw'],
};

/** Whether a link written bare is still only the address it is, and so a link by that alone. */
export function standsFor(label: string, href: string): boolean {
  return [label, `mailto:${label}`, `http://${label}`].includes(href);
}

function marksOf(marks: readonly Mark[], space: boolean, implicit?: Mark): string {
  const said: string[] = [];
  for (const mark of marks) {
    const name = mark.type.name;
    // A bare address is a link by being an address; how a character is spelled says nothing.
    if (name === 'source' || (implicit && mark.eq(implicit))) continue;
    // Emphasis cannot begin or end on a space, so a space's emphasis says nothing.
    if (space && (name === 'em' || name === 'strong' || name === 'strike')) continue;
    said.push(
      name === 'link'
        ? `link ${JSON.stringify([mark.attrs.href, mark.attrs.title || null])}`
        : name,
    );
  }
  return said.sort().join(',');
}

type Run = { text: string; marks: string } | { node: unknown; marks: string };

/** A block's text as runs of one formatting, its line breaks one space apart from nothing, and its edges bare. */
function runs(node: PMNode): Run[] {
  const out: Run[] = [];
  // A heading and a table's cell are taken as one line: a break there reads as a space.
  const oneLine = node.type.name !== 'paragraph';
  const text = (value: string, marks: readonly Mark[], implicit?: Mark) => {
    for (const part of value.split(/(\s+)/)) {
      if (!part) continue;
      const space = /^\s/.test(part);
      const own = marksOf(marks, space, implicit);
      const code = marks.some((mark) => mark.type.name === 'code');
      // Space with a line break in it reads as the line break.
      const said = space && !code && part.includes('\n') ? '\n' : part;
      const last = out[out.length - 1];
      if (last && 'text' in last && last.marks === own) last.text += said;
      else out.push({ text: said, marks: own });
    }
  };
  node.forEach((child, _, index) => {
    if (child.isText) {
      const link = child.marks.find((mark) => mark.type.name === 'link');
      const alone =
        link?.attrs.form === 'literal' &&
        standsFor(child.text ?? '', String(link.attrs.href)) &&
        !(index > 0 && link.isInSet(node.child(index - 1).marks)) &&
        !(index + 1 < node.childCount && link.isInSet(node.child(index + 1).marks));
      text(child.text ?? '', child.marks, alone ? link : undefined);
      return;
    }
    // Code is text: nothing else can be it.
    const marks = child.marks.filter((mark) => mark.type.name !== 'code');
    const isBreak = child.type.name === 'soft_break' || child.type.name === 'hard_break';
    if (isBreak && oneLine) text(' ', marks);
    else if (child.type.name === 'soft_break') text('\n', marks);
    else {
      out.push({
        node: meaning(child),
        marks: marksOf(marks, child.type.name === 'hard_break'),
      });
    }
  });
  for (const run of out) {
    if ('text' in run) run.text = run.text.replace(/[^\S\n]*\n\s*/g, '\n');
  }
  // A break with nothing after it breaks nothing.
  while (out.length > 0) {
    const end = out[out.length - 1] as Run;
    const idle =
      'text' in end ? end.text.trim() === '' : (end.node as { type: string }).type === 'hard_break';
    if (!idle) break;
    out.pop();
  }
  const first = out[0];
  if (first && 'text' in first) first.text = first.text.replace(/^\s+/, '');
  const last = out[out.length - 1];
  if (last && 'text' in last) last.text = last.text.replace(/\s+$/, '');
  return out.filter((run) => !('text' in run) || run.text !== '');
}

/** Whether a block says nothing, as Markdown has no empty paragraph. */
export const isEmpty = (node: PMNode): boolean =>
  node.type.name === 'paragraph' && runs(node).length === 0;

/**
 * The blocks of a container as Markdown can say them: no empty paragraph; and a list straight under a paragraph cannot begin with
 * an empty item, which would be read as more of the paragraph.
 */
export function saying(node: PMNode): PMNode[] {
  const blocks = Array.from({ length: node.childCount }, (_, i) => node.child(i)).filter(
    (child) => !isEmpty(child),
  );
  const out: PMNode[] = [];
  for (const block of blocks) {
    let shown: PMNode | undefined = block;
    if (isList(block) && out[out.length - 1]?.type.name === 'paragraph') {
      let from = 0;
      while (from < block.childCount && saysNothing(block.child(from))) from++;
      if (from === block.childCount) shown = undefined;
      else if (from > 0) {
        shown = block.copy(block.content.cut(offsetOf(block, from)));
      }
    }
    if (shown) out.push(shown);
  }
  return out;
}

const isList = (node: PMNode) =>
  node.type.name === 'bullet_list' || node.type.name === 'ordered_list';
const saysNothing = (item: PMNode) =>
  Array.from({ length: item.childCount }, (_, i) => item.child(i)).every(isEmpty);
const offsetOf = (node: PMNode, index: number) => {
  let offset = 0;
  for (let i = 0; i < index; i++) offset += node.child(i).nodeSize;
  return offset;
};

export type BlockKind =
  'paragraph' | 'list' | 'quote' | 'table' | 'rule' | 'heading' | 'code' | 'other';

/** Whether two blocks, the second straight under the first, would run into one another with no empty line between them. */
export function runTogether(first: BlockKind, second: BlockKind): boolean {
  if (second === 'paragraph') return ['paragraph', 'list', 'quote', 'table'].includes(first);
  if (second === 'table') return ['paragraph', 'list', 'quote', 'table'].includes(first);
  // Dashes under a paragraph would make it a heading.
  if (second === 'rule') return first === 'paragraph';
  return second === 'quote' && first === 'quote';
}

const KINDS: Readonly<Record<string, BlockKind>> = {
  paragraph: 'paragraph',
  bullet_list: 'list',
  ordered_list: 'list',
  blockquote: 'quote',
  table: 'table',
  horizontal_rule: 'rule',
  heading: 'heading',
  code_block: 'code',
};

const kind = (node: PMNode): BlockKind => KINDS[node.type.name] ?? 'other';

/**
 * Whether a list reads as a loose one. One item of one block cannot be loose, and an item whose blocks would run into one another
 * makes its list loose whatever it was meant to be.
 */
export function isLoose(list: PMNode): boolean {
  const items = Array.from({ length: list.childCount }, (_, i) => saying(list.child(i)));
  const parted = items.some((blocks) =>
    blocks.some((block, i) => i > 0 && runTogether(kind(blocks[i - 1] as PMNode), kind(block))),
  );
  if (parted) return true;
  if (items.length === 1 && (items[0]?.length ?? 0) < 2) return false;
  return !list.attrs.tight;
}

export function meaning(node: PMNode, header = false): unknown {
  const name = node.type.name;
  // A table's first row is its header, whatever its cells are called, and says how each column is set.
  const said: Record<string, unknown> = { type: name === 'table_header' ? 'table_cell' : name };
  for (const attribute of SAID[name] ?? []) said[attribute] = node.attrs[attribute] || null;
  // A box to tick begins a paragraph.
  if (name === 'list_item' && saying(node)[0]?.type.name !== 'paragraph') said.checked = null;
  else if (name === 'list_item') said.checked = node.attrs.checked;
  if (node.type.spec.tableRole === 'cell' || node.type.spec.tableRole === 'header_cell') {
    said.align = header ? node.attrs.align || null : null;
  }
  if (name === 'bullet_list' || name === 'ordered_list') said.loose = isLoose(node);
  if (name === 'code_block') {
    said.info = String(node.attrs.info).trim();
    said.text = node.textContent;
  } else if (node.inlineContent) {
    said.content = runs(node);
  } else if (node.childCount > 0) {
    said.content = saying(node).map((child, index) =>
      meaning(child, name === 'table' ? index === 0 : header),
    );
  }
  if (name === 'table') rectangle(said.content as { content?: unknown[] }[]);
  return said;
}

/** Gives each row of a table's meaning as many cells as the longest: a row short of cells reads as having empty ones. */
function rectangle(rows: { content?: unknown[] }[]): void {
  const columns = Math.max(0, ...rows.map((row) => row.content?.length ?? 0));
  for (const row of rows) {
    const cells = (row.content ??= []);
    while (cells.length < columns) {
      cells.push({ type: 'table_cell', align: null, content: [] });
    }
  }
}

export const sameMeaning = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
