/**
 * What `MarkdownEditor`'s toolbar and keys do to a document, and what is on where the caret is. ProseMirror commands over the
 * editor's schema: no view, no React.
 */
import { chainCommands, exitCode, lift, setBlockType, toggleMark } from 'prosemirror-commands';
import type { MarkType, Node as PMNode, NodeType } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import {
  Selection,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from 'prosemirror-state';
import { addRowAfter, goToNextCell, isInTable, selectedRect } from 'prosemirror-tables';
import { schema } from '../../markdown/schema';

const { nodes, marks } = schema;

/** The nodes the caret is inside, from the innermost out, with where each begins. */
function around(state: EditorState): { node: PMNode; pos: number; depth: number }[] {
  const { $from } = state.selection;
  const out = [];
  for (let depth = $from.depth; depth > 0; depth--) {
    out.push({ node: $from.node(depth), pos: $from.before(depth), depth });
  }
  return out;
}

const within = (state: EditorState, type: NodeType) =>
  around(state).find(({ node }) => node.type === type);

export const isList = (node: PMNode) =>
  node.type === nodes.bullet_list || node.type === nodes.ordered_list;

const nearestList = (state: EditorState) => around(state).find(({ node }) => isList(node));

/** Whether a mark is on the selection, or on what will be typed. */
export function markIsOn(state: EditorState, type: MarkType): boolean {
  const { from, to, empty, $from } = state.selection;
  if (empty) return !!type.isInSet(state.storedMarks ?? $from.marks());
  return state.doc.rangeHasMark(from, to, type);
}

/** `paragraph`, `code`, or a heading's level: what the caret's block is. */
export function blockStyle(state: EditorState): 'paragraph' | 'code' | 1 | 2 | 3 | 4 | 5 | 6 {
  const { parent } = state.selection.$from;
  if (parent.type === nodes.code_block) return 'code';
  if (parent.type === nodes.heading) return Number(parent.attrs.level) as 1 | 2 | 3 | 4 | 5 | 6;
  return 'paragraph';
}

/** Makes the selection code. A block of code has lines, not Markdown's line breaks: those become its newlines. */
const makeCode: Command = (state, dispatch) => {
  if (!setBlockType(nodes.code_block)(state)) return false;
  const { from, to } = state.selection;
  const breaks: number[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.inlineContent) return true;
    node.forEach((child, offset) => {
      if (child.type === nodes.soft_break || child.type === nodes.hard_break) {
        breaks.push(pos + 1 + offset);
      }
    });
    return false;
  });
  const tr = state.tr;
  // A break and a newline are one place each, so no other place moves.
  for (const at of breaks) tr.replaceWith(at, at + 1, schema.text('\n'));
  dispatch?.(tr.setBlockType(from, to, nodes.code_block).scrollIntoView());
  return true;
};

export function setStyle(style: 'paragraph' | 'code' | number): Command {
  if (style === 'paragraph') return setBlockType(nodes.paragraph);
  if (style === 'code') return makeCode;
  return setBlockType(nodes.heading, { level: style });
}

export type ListKind = 'bullet' | 'ordered' | 'task';

export function listKind(state: EditorState): ListKind | undefined {
  const list = nearestList(state)?.node;
  if (!list) return undefined;
  if (within(state, nodes.list_item)?.node.attrs.checked !== null) return 'task';
  return list.type === nodes.ordered_list ? 'ordered' : 'bullet';
}

/** Gives every item of the list the caret is in a box to tick, or takes the boxes away. */
function setBoxes(on: boolean): Command {
  return (state, dispatch) => {
    const list = nearestList(state);
    if (!list) return false;
    const tr = state.tr;
    list.node.forEach((item, offset) => {
      const checked = on ? (item.attrs.checked ?? false) : null;
      tr.setNodeMarkup(list.pos + 1 + offset, undefined, { ...item.attrs, checked });
    });
    dispatch?.(tr);
    return true;
  };
}

/**
 * Makes the selection a list of a kind, changes the list it is in to that kind, or takes it out of the list. A task list is a
 * list whose items have boxes, numbered or not.
 */
export function toggleList(kind: ListKind): Command {
  const type = kind === 'ordered' ? nodes.ordered_list : nodes.bullet_list;
  return (state, dispatch, view) => {
    const current = listKind(state);
    if (current === kind) return liftListItem(nodes.list_item)(state, dispatch, view);
    const list = nearestList(state);
    if (!list) {
      let wrapped: Transaction | undefined;
      if (!wrapInList(type)(state, (tr) => (wrapped = tr)) || !wrapped) return false;
      if (kind === 'task') {
        // One change with the wrapping, so that one undo takes both back.
        const tr = wrapped;
        setBoxes(true)(state.apply(tr), (boxes) => boxes.steps.forEach((step) => tr.step(step)));
      }
      dispatch?.(wrapped);
      return true;
    }
    const tr = state.tr;
    // Boxes go on a list of either kind; the other two say which kind it is.
    if (kind !== 'task' && list.node.type !== type) {
      tr.setNodeMarkup(list.pos, type, { gap: list.node.attrs.gap, tight: list.node.attrs.tight });
    }
    list.node.forEach((item, offset) => {
      const checked = kind === 'task' ? (item.attrs.checked ?? false) : null;
      tr.setNodeMarkup(list.pos + 1 + offset, undefined, { ...item.attrs, checked });
    });
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

/** Ticks or clears the box of the item the caret is in. */
export const toggleTick: Command = (state, dispatch) => {
  const item = within(state, nodes.list_item);
  if (!item || item.node.attrs.checked === null) return false;
  dispatch?.(
    state.tr.setNodeMarkup(item.pos, undefined, {
      ...item.node.attrs,
      checked: !item.node.attrs.checked,
    }),
  );
  return true;
};

export const isQuoted = (state: EditorState) => !!within(state, nodes.blockquote);

export const toggleQuote: Command = (state, dispatch, view) => {
  if (isQuoted(state)) return lift(state, dispatch, view);
  const { $from, $to } = state.selection;
  // Round whole lists: wrapping some of a list's items would make a list of quoted lists.
  const range = $from.blockRange($to, (parent) => !isList(parent));
  if (!range?.parent.canReplaceWith(range.startIndex, range.endIndex, nodes.blockquote)) {
    return false;
  }
  dispatch?.(state.tr.wrap(range, [{ type: nodes.blockquote }]).scrollIntoView());
  return true;
};

/** Puts a block after the caret's, with a paragraph to go on in after it where there is none. */
function insertBlock(block: PMNode, enter: boolean): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if ($from.parent.type.spec.code || isInTable(state)) return false;
    // Without the marks where the caret is: a node given them would be another node.
    const tr = state.tr.replaceSelectionWith(block, false);
    // Where the block went, found by identity: replacing a selection can split what was there.
    let at = -1;
    tr.doc.descendants((node, pos) => {
      if (node === block) at = pos;
    });
    if (at < 0) return false;
    const after = at + block.nodeSize;
    const next = tr.doc.resolve(after).nodeAfter;
    if (!next?.isTextblock) tr.insert(after, nodes.paragraph.create());
    tr.setSelection(
      enter ? Selection.near(tr.doc.resolve(at + 1)) : TextSelection.create(tr.doc, after + 1),
    );
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

export const insertRule: Command = (state, dispatch, view) =>
  insertBlock(nodes.horizontal_rule.create(), false)(state, dispatch, view);

/** A table of a header row and one more, two columns wide, with the caret in its first cell. */
export const insertTable: Command = (state, dispatch, view) => {
  const row = (type: NodeType) => nodes.table_row.create(null, [type.create(), type.create()]);
  const table = nodes.table.create(null, [row(nodes.table_header), row(nodes.table_cell)]);
  return insertBlock(table, true)(state, dispatch, view);
};

/** Puts an inline node where the selection is, where one may be. */
function insertInline(node: PMNode): Command {
  return (state, dispatch) => {
    const { parent } = state.selection.$from;
    if (!parent.inlineContent || parent.type.spec.code) return false;
    dispatch?.(state.tr.replaceSelectionWith(node, false).scrollIntoView());
    return true;
  };
}

export const insertImage = (src: string, alt: string, title: string): Command =>
  insertInline(nodes.image.create({ src, alt, title: title || null }));

const insertBreak: Command = (state, dispatch, view) => {
  const { parent } = state.selection.$from;
  // A heading and a table's cell are one line.
  if (parent.type !== nodes.paragraph) return false;
  return insertInline(nodes.hard_break.create())(state, dispatch, view);
};

export const hardBreak: Command = chainCommands(exitCode, insertBreak);

export interface Link {
  readonly href: string;
  readonly title: string;
  /** The text it is on, empty where there is none. */
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/** The link the caret is in, or what a new one would be put on. */
export function linkAt(state: EditorState): Link & { readonly exists: boolean } {
  const { from, to, empty, $from } = state.selection;
  let start = from;
  let end = to;
  const found = empty
    ? $from.marks().concat($from.nodeAfter?.marks ?? [])
    : (state.doc.nodeAt(from)?.marks ?? []);
  const mark = marks.link.isInSet(found);
  if (mark) {
    // The whole of the link round the caret.
    const parent = $from.parent;
    let offset = $from.start();
    let runStart = -1;
    parent.forEach((child) => {
      const next = offset + child.nodeSize;
      if (mark.isInSet(child.marks)) {
        if (runStart < 0) runStart = offset;
        if (runStart <= from && next >= from) {
          start = Math.min(from, runStart);
          end = Math.max(to, next);
        }
      } else runStart = -1;
      offset = next;
    });
  }
  return {
    exists: !!mark,
    href: String(mark?.attrs.href ?? ''),
    title: String(mark?.attrs.title ?? ''),
    text: state.doc.textBetween(start, end),
    from: start,
    to: end,
  };
}

/** Puts a link on a stretch, or with no text selected writes the text and links it; with no address, takes links off. */
export function setLink(
  { from, to }: { from: number; to: number },
  href: string,
  title: string,
  text: string,
): Command {
  return (state, dispatch) => {
    const parent = state.doc.resolve(from).parent;
    if (!parent.inlineContent || parent.type.spec.code) return false;
    const tr = state.tr.removeMark(from, to, marks.link);
    if (href) {
      const mark = marks.link.create({ href, title: title || null });
      if (from === to) {
        const shown = text || href;
        tr.insertText(shown, from);
        tr.addMark(from, from + shown.length, mark);
        tr.setSelection(TextSelection.create(tr.doc, from + shown.length));
      } else tr.addMark(from, to, mark);
    }
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

export const toggle = (name: 'strong' | 'em' | 'strike' | 'code'): Command =>
  toggleMark(marks[name]);

/** Enter in a list: a new item, unticked where the one before had a box. */
export const splitItem: Command = (state, dispatch, view) => {
  const item = within(state, nodes.list_item)?.node;
  if (!item) return false;
  const attrs = { checked: item.attrs.checked === null ? null : false };
  return splitListItem(nodes.list_item, attrs)(state, dispatch, view);
};

export const indentItem = sinkListItem(nodes.list_item);
export const outdentItem = liftListItem(nodes.list_item);

/** Enter in a table goes down a row, adding one under the last. */
export const cellBelow: Command = (state, dispatch) => {
  if (!isInTable(state)) return false;
  const rect = selectedRect(state);
  const row = rect.bottom;
  if (row < rect.map.height) {
    const cell = rect.tableStart + rect.map.positionAt(row, rect.left, rect.table);
    dispatch?.(state.tr.setSelection(Selection.near(state.doc.resolve(cell + 1))).scrollIntoView());
    return true;
  }
  if (!dispatch) return true;
  return addRowAfter(state, (tr) => {
    const table = tr.doc.nodeAt(rect.tableStart - 1);
    if (!table) return dispatch(tr);
    let cell = rect.tableStart;
    for (let i = 0; i < table.childCount - 1; i++) cell += table.child(i).nodeSize;
    cell += 1;
    for (let i = 0; i < rect.left; i++) cell += table.lastChild?.child(i).nodeSize ?? 0;
    dispatch(tr.setSelection(Selection.near(tr.doc.resolve(cell + 1))).scrollIntoView());
  });
};

export const nextCell = goToNextCell(1);
export const previousCell = goToNextCell(-1);
