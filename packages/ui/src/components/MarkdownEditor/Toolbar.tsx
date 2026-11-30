'use client';

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import type { Command, EditorState } from 'prosemirror-state';
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  isInTable,
} from 'prosemirror-tables';
import { schema } from '../../markdown/schema';
import { Icon, type IconName } from '../Icon/Icon';
import { Menu } from '../Menu/Menu';
import {
  blockStyle,
  insertRule,
  insertTable,
  isQuoted,
  listKind,
  markIsOn,
  setStyle,
  toggle,
  toggleList,
  toggleQuote,
} from './commands';
import styles from './MarkdownEditor.module.css';

export interface ToolbarProps {
  state: EditorState;
  run: (command: Command) => void;
  onLink: () => void;
  onImage: () => void;
}

const STYLES = [
  ['paragraph', 'Paragraph'],
  [1, 'Heading 1'],
  [2, 'Heading 2'],
  [3, 'Heading 3'],
  [4, 'Heading 4'],
  [5, 'Heading 5'],
  [6, 'Heading 6'],
  ['code', 'Code block'],
] as const;

interface ButtonProps {
  label: string;
  icon: IconName;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function Tool({ label, icon, pressed, disabled, onClick }: ButtonProps) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      // Held, not left out: a button that is not there for the keyboard would move the others.
      aria-disabled={disabled || undefined}
      tabIndex={-1}
      onClick={disabled ? undefined : onClick}
    >
      <Icon name={icon} size="sm" aria-hidden />
    </button>
  );
}

/**
 * The rich view's toolbar: one stop in the Tab order, with the arrows, Home and End between its buttons. What cannot be done where
 * the caret is says so and does nothing.
 */
export function Toolbar({ state, run, onLink, onImage }: ToolbarProps) {
  const bar = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [menu, setMenu] = useState<'style' | 'table' | null>(null);
  const style = blockStyle(state);
  const code = style === 'code';
  const list = listKind(state);
  const inTable = isInTable(state);
  const styleName = STYLES.find(([value]) => value === style)?.[1] ?? 'Paragraph';

  const tools = () =>
    Array.from(
      bar.current?.querySelectorAll<HTMLButtonElement>('[data-tool] > button, button') ?? [],
    )
      // A menu's own entries are the menu's.
      .filter((button) => !button.closest('[role="menu"]'));

  // The one button Tab stops at is the last one that had the focus.
  const stop = (element: HTMLDivElement | null) => {
    bar.current = element;
    tools().forEach((button, index) => {
      button.tabIndex = index === Math.min(current, tools().length - 1) ? 0 : -1;
    });
  };

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = tools();
    const at = all.indexOf(event.target as HTMLButtonElement);
    if (at < 0) return;
    const to = {
      ArrowRight: (at + 1) % all.length,
      ArrowLeft: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    all[to]?.focus();
  };

  const group = (children: ReactNode) => <div className={styles.group}>{children}</div>;
  const mark = (name: 'strong' | 'em' | 'strike' | 'code', label: string, icon: IconName) => (
    <Tool
      label={label}
      icon={icon}
      pressed={markIsOn(state, schema.marks[name])}
      disabled={code}
      onClick={() => run(toggle(name))}
    />
  );

  return (
    // The keys move between the buttons inside, which are what takes the focus.
    <div
      ref={stop}
      role="toolbar"
      tabIndex={-1}
      aria-label="Formatting"
      className={styles.toolbar}
      onKeyDown={move}
      onFocus={(event) => {
        const at = tools().indexOf(event.target as unknown as HTMLButtonElement);
        if (at >= 0 && at !== current) setCurrent(at);
      }}
      // The caret stays where it is while a button is pressed.
      onMouseDown={(event) => event.preventDefault()}
    >
      <Menu
        aria-label="Block style"
        align="left"
        width={200}
        open={menu === 'style'}
        onClose={() => setMenu(null)}
        items={STYLES.map(([value, label]) => ({
          label,
          checked: value === style,
          onSelect: () => run(setStyle(value)),
        }))}
        trigger={
          <button
            type="button"
            className={styles.style}
            aria-haspopup="menu"
            aria-expanded={menu === 'style'}
            aria-label={`Block style: ${styleName}`}
            tabIndex={-1}
            onClick={() => setMenu(menu === 'style' ? null : 'style')}
          >
            <span>{styleName}</span>
            <Icon name="chevron-down" size="sm" aria-hidden />
          </button>
        }
      />
      {group(
        <>
          {mark('strong', 'Bold', 'bold')}
          {mark('em', 'Italic', 'italic')}
          {mark('strike', 'Strikethrough', 'strikethrough')}
          {mark('code', 'Code', 'code')}
          <Tool
            label="Link"
            icon="link"
            pressed={markIsOn(state, schema.marks.link)}
            disabled={code}
            onClick={onLink}
          />
        </>,
      )}
      {group(
        <>
          <Tool
            label="Bulleted list"
            icon="list"
            pressed={list === 'bullet'}
            onClick={() => run(toggleList('bullet'))}
          />
          <Tool
            label="Numbered list"
            icon="list-ordered"
            pressed={list === 'ordered'}
            onClick={() => run(toggleList('ordered'))}
          />
          <Tool
            label="Task list"
            icon="list-todo"
            pressed={list === 'task'}
            onClick={() => run(toggleList('task'))}
          />
          <Tool
            label="Quote"
            icon="text-quote"
            pressed={isQuoted(state)}
            onClick={() => run(toggleQuote)}
          />
        </>,
      )}
      {group(
        <>
          <Tool label="Image" icon="image" disabled={code} onClick={onImage} />
          {inTable ? (
            <Menu
              aria-label="Table"
              align="left"
              width={220}
              open={menu === 'table'}
              onClose={() => setMenu(null)}
              items={[
                { label: 'Add row above', onSelect: () => run(addRowBefore) },
                { label: 'Add row below', onSelect: () => run(addRowAfter) },
                { label: 'Add column left', onSelect: () => run(addColumnBefore) },
                { label: 'Add column right', onSelect: () => run(addColumnAfter) },
                { type: 'separator' },
                { label: 'Delete row', destructive: true, onSelect: () => run(deleteRow) },
                { label: 'Delete column', destructive: true, onSelect: () => run(deleteColumn) },
                { label: 'Delete table', destructive: true, onSelect: () => run(deleteTable) },
              ]}
              trigger={
                <button
                  type="button"
                  className={styles.tool}
                  aria-label="Table options"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'table'}
                  title="Table options"
                  tabIndex={-1}
                  onClick={() => setMenu(menu === 'table' ? null : 'table')}
                >
                  <Icon name="table" size="sm" aria-hidden />
                </button>
              }
            />
          ) : (
            <Tool
              label="Insert table"
              icon="table"
              disabled={code}
              onClick={() => run(insertTable)}
            />
          )}
          <Tool
            label="Divider"
            icon="minus"
            disabled={code || inTable}
            onClick={() => run(insertRule)}
          />
        </>,
      )}
      {group(
        <>
          <Tool label="Undo" icon="undo-2" disabled={!undoDepth(state)} onClick={() => run(undo)} />
          <Tool label="Redo" icon="redo-2" disabled={!redoDepth(state)} onClick={() => run(redo)} />
        </>,
      )}
    </div>
  );
}
