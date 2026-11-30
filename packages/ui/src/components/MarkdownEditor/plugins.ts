/**
 * How the rich view answers typing: the keys, the Markdown typed that makes its block, and the shape tables must keep.
 */
import { baseKeymap, chainCommands } from 'prosemirror-commands';
import { gapCursor } from 'prosemirror-gapcursor';
import { history, redo, undo } from 'prosemirror-history';
import {
  inputRules,
  InputRule,
  textblockTypeInputRule,
  undoInputRule,
  wrappingInputRule,
} from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection, type Command, type Transaction } from 'prosemirror-state';
import { tableEditing } from 'prosemirror-tables';
import { schema } from '../../markdown/schema';
import {
  cellBelow,
  hardBreak,
  indentItem,
  nextCell,
  outdentItem,
  previousCell,
  setStyle,
  splitItem,
  toggle,
  toggleList,
  toggleQuote,
  toggleTick,
} from './commands';

const { nodes } = schema;

/** Markdown typed at the start of a line makes what it says. */
const typing = inputRules({
  rules: [
    textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading, (match) => ({
      level: match[1]?.length ?? 1,
    })),
    wrappingInputRule(/^([-*+])\s$/, nodes.bullet_list, (match) => ({ marker: match[1] })),
    wrappingInputRule(
      /^(\d{1,9})([.)])\s$/,
      nodes.ordered_list,
      (match) => ({ start: Number(match[1]), delimiter: match[2] }),
      (match, node) => node.childCount + Number(node.attrs.start) === Number(match[1]),
    ),
    wrappingInputRule(/^>\s$/, nodes.blockquote),
    textblockTypeInputRule(/^```$/, nodes.code_block),
    // A box, typed at the start of a list's item.
    new InputRule(/^\[([ xX])\]\s$/, (state, match, start, end) => {
      const { $from } = state.selection;
      const item = $from.node(-1);
      if (item?.type !== nodes.list_item || $from.index(-1) !== 0) return null;
      const tr = state.tr.delete(start, end);
      return tr.setNodeMarkup($from.before(-1), undefined, {
        ...item.attrs,
        checked: match[1] !== ' ',
      });
    }),
    // Three dashes alone make a rule, with a paragraph to go on in.
    new InputRule(/^(?:---|\*\*\*)$/, (state, _match, start, end) => {
      const { $from } = state.selection;
      if ($from.parent.type !== nodes.paragraph || $from.depth !== 1 || end !== $from.end()) {
        return null;
      }
      const from = start - 1;
      const tr = state.tr.replaceWith(from, $from.after(), [
        nodes.horizontal_rule.create(),
        nodes.paragraph.create(),
      ]);
      return tr.setSelection(TextSelection.create(tr.doc, from + 2));
    }),
  ],
});

/**
 * Escape, then Tab, leaves the editor from inside a list or a table, where Tab has work of its own. Any other key takes that
 * back.
 */
function leaving(): { plugin: Plugin; keys: (command: Command) => Command } {
  let leave = false;
  return {
    plugin: new Plugin({
      props: {
        handleKeyDown: (_view, event) => {
          if (event.key === 'Escape') leave = true;
          else if (event.key !== 'Tab' && event.key !== 'Shift') leave = false;
          return false;
        },
      },
    }),
    keys: (command) => (state, dispatch, view) => {
      if (leave) {
        leave = false;
        return false;
      }
      return command(state, dispatch, view);
    },
  };
}

export interface PluginActions {
  /** Ctrl or Cmd with K: the app's dialog for a link. */
  readonly link: () => void;
}

export function plugins({ link }: PluginActions): Plugin[] {
  const way = leaving();
  const keys: Record<string, Command> = {
    'Mod-z': undo,
    'Shift-Mod-z': redo,
    'Mod-y': redo,
    Backspace: chainCommands(undoInputRule, baseKeymap.Backspace as Command),
    'Mod-b': toggle('strong'),
    'Mod-i': toggle('em'),
    'Mod-e': toggle('code'),
    'Shift-Mod-x': toggle('strike'),
    'Mod-k': () => {
      link();
      return true;
    },
    'Mod-Alt-0': setStyle('paragraph'),
    'Shift-Mod-7': toggleList('ordered'),
    'Shift-Mod-8': toggleList('bullet'),
    'Shift-Mod-9': toggleList('task'),
    'Mod->': toggleQuote,
    'Shift-Enter': hardBreak,
    'Mod-Enter': chainCommands(toggleTick, hardBreak),
    Enter: chainCommands(splitItem, cellBelow, baseKeymap.Enter as Command),
    Tab: way.keys(chainCommands(nextCell, indentItem)),
    'Shift-Tab': way.keys(chainCommands(previousCell, outdentItem)),
  };
  for (let level = 1; level <= 6; level++) keys[`Mod-Alt-${level}`] = setStyle(level);
  return [
    typing,
    way.plugin,
    keymap(keys),
    keymap(baseKeymap),
    history(),
    gapCursor(),
    shape(),
    tableEditing(),
  ];
}

/**
 * What Markdown can say is what the view shows. A table has a header row, one kind of cell below it, and one alignment for a
 * column, so rows and columns added or removed are made so; and a table's cell and a heading that is not underlined are one
 * line, so a line break put in one is a space.
 */
function shape(): Plugin {
  return new Plugin({
    appendTransaction(transactions, _before, state) {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      const tr = state.tr;
      const breaks: { at: number; marks: PMNode['marks'] }[] = [];
      // Neither change moves a place: markup is all that changes, and a break and a space are one place each.
      state.doc.descendants((node, pos) => {
        if (node.type === nodes.table) alignCells(tr, node, pos);
        if (!node.inlineContent) return true;
        if (oneLine(node)) {
          node.forEach((child, offset) => {
            const at = pos + 1 + offset;
            const { marks } = child;
            if (child.type === nodes.hard_break) breaks.push({ at, marks });
            // A newline among the characters, as text moved out of a block of code has.
            for (let i = 0; (i = (child.text ?? '').indexOf('\n', i)) >= 0; i++) {
              breaks.push({ at: at + i, marks });
            }
          });
        }
        return false;
      });
      for (const { at, marks } of breaks) tr.replaceWith(at, at + 1, schema.text(' ', marks));
      return tr.docChanged ? tr : null;
    },
  });
}

const oneLine = (node: PMNode) =>
  node.type === nodes.table_header ||
  node.type === nodes.table_cell ||
  (node.type === nodes.heading && node.attrs.underline === null);

function alignCells(tr: Transaction, table: PMNode, tablePos: number): void {
  // A column's alignment is whichever of its cells has one: a row just added has none, wherever it was added.
  const aligns: unknown[] = [];
  table.forEach((row) =>
    row.forEach((cell, _offset, column) => {
      aligns[column] ??= cell.attrs.align;
    }),
  );
  table.forEach((row, rowOffset, rowIndex) => {
    row.forEach((cell, cellOffset, column) => {
      const type = rowIndex === 0 ? nodes.table_header : nodes.table_cell;
      const align = aligns[column] ?? null;
      if (cell.type !== type || cell.attrs.align !== align) {
        tr.setNodeMarkup(tablePos + 1 + rowOffset + 1 + cellOffset, type, {
          ...cell.attrs,
          align,
        });
      }
    });
  });
}
