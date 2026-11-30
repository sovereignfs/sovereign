'use client';

import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type Ref,
  type TextareaHTMLAttributes,
} from 'react';
import { fromEditorValue, toEditorValue } from '../../text/editorValue';
import { createHighlighter, type HighlightLanguage, type SyntaxToken } from '../../text/highlight';
import { continueBlock, indentLines, type TextEdit } from './editing';
import { movesByPage, pageCaret, showCaret } from './paging';
import styles from './SourceEditor.module.css';

export type SourceEditorLanguage = HighlightLanguage;

export interface SourceEditorProps extends Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'defaultValue' | 'onChange' | 'wrap' | 'children'
> {
  /** The text, with whatever line breaks it has. Give it with `onChange`, or use `defaultValue`. */
  value?: string;
  defaultValue?: string;
  /** The whole new text after the person changed it. Lines they did not touch keep their bytes. */
  onChange?: (value: string) => void;
  /** What the text is, for its colours and for what Enter does. Default `markdown`. */
  language?: SourceEditorLanguage;
  lineNumbers?: boolean;
  invalid?: boolean;
  /** A text with more characters than this is edited without colours, to stay quick. Default 100 000. */
  highlightLimit?: number;
  ref?: Ref<HTMLTextAreaElement>;
}

const Line = memo(function Line({ tokens }: { tokens: readonly SyntaxToken[] }) {
  return (
    <div className={styles.line}>
      {tokens.length === 0 ? (
        <br />
      ) : (
        tokens.map((token, index) =>
          token.kind ? (
            <span key={index} className={styles[token.kind]}>
              {token.text}
            </span>
          ) : (
            token.text
          ),
        )
      )}
    </div>
  );
});

/** Types an edit into the field as the browser would, so that its own undo covers it. */
function type(field: HTMLTextAreaElement, edit: TextEdit) {
  field.setSelectionRange(edit.from, edit.to);
  const command = edit.insert === '' ? 'delete' : 'insertText';
  const typed =
    typeof document.execCommand === 'function' && document.execCommand(command, false, edit.insert);
  if (!typed) {
    field.setRangeText(edit.insert, edit.from, edit.to, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  field.setSelectionRange(edit.selectionStart, edit.selectionEnd);
}

/**
 * SourceEditor — plain text with Markdown or MDX colours. A `textarea` over a coloured copy of the same text, so that selection,
 * input methods, undo, spelling, screen readers and a phone's keyboard are the browser's own. Every line keeps its own line break,
 * and a byte order mark and a missing final line break stay. Tab leaves the field; Ctrl or Cmd with `]` and `[` indents and
 * outdents; in Markdown and MDX, Enter goes on with a list or a quote and, on an empty item, ends it; the page keys move the
 * caret by what the box shows.
 *
 * Label it with `FormField`, `aria-label` or `aria-labelledby`.
 */
export function SourceEditor({
  value,
  defaultValue,
  onChange,
  language = 'markdown',
  lineNumbers = false,
  invalid = false,
  highlightLimit = 100_000,
  className,
  rows = 12,
  spellCheck = language !== 'text',
  autoCapitalize = 'off',
  autoCorrect = 'off',
  readOnly,
  disabled,
  onKeyDown,
  'aria-invalid': ariaInvalid,
  'aria-describedby': describedBy,
  ...rest
}: SourceEditorProps) {
  const [own, setOwn] = useState(defaultValue ?? '');
  const text = value ?? own;
  const shown = useMemo(() => toEditorValue(text), [text]);
  const long = shown.length > highlightLimit;
  const highlighter = useMemo(() => createHighlighter(language), [language]);
  const lines = useMemo(
    () => (long ? null : highlighter.highlight(shown)),
    [highlighter, shown, long],
  );
  // The text as it was last given from outside, whose lines keep their bytes, and what the editor last made of it.
  const given = useRef(text);
  const made = useRef(text);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef(false);
  const noticeId = useId();

  // The browser looks for the caret as it types, before the field has grown: after much is put in at once, look again.
  useLayoutEffect(() => {
    if (!typed.current) return;
    typed.current = false;
    if (box.current) showCaret(box.current);
  }, [shown]);

  const change = (event: ChangeEvent<HTMLTextAreaElement>) => {
    if (text !== made.current) given.current = text;
    const next = fromEditorValue(given.current, event.target.value);
    made.current = next;
    typed.current = true;
    setOwn(next);
    if (next !== text) onChange?.(next);
  };

  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled || event.nativeEvent.isComposing) return;
    const field = event.currentTarget;
    const copy = field.previousElementSibling;
    // A long text has no copy: its field scrolls itself, and the browser pages in it.
    if (copy && box.current && movesByPage(event, navigator.platform)) {
      event.preventDefault();
      pageCaret(field, copy, box.current, event.key === 'PageDown', event.shiftKey);
      return;
    }
    if (readOnly) return;
    const { selectionStart, selectionEnd } = field;
    const command = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    if (command && (event.key === ']' || event.key === '[')) {
      event.preventDefault();
      const edit = indentLines(field.value, selectionStart, selectionEnd, event.key === '[');
      if (edit) type(field, edit);
      return;
    }
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
    if (event.key !== 'Enter' || !plain || language === 'text') return;
    // Not in a block of code, where a dash is only a dash.
    const row = field.value.slice(0, selectionStart).split('\n').length - 1;
    const tokens = lines?.[row];
    if (tokens && tokens.length === 1 && tokens[0]?.kind === 'code') return;
    const edit = continueBlock(field.value, selectionStart, selectionEnd);
    if (!edit) return;
    event.preventDefault();
    type(field, edit);
  };

  const classes = [
    styles.root,
    long ? styles.long : undefined,
    lineNumbers && !long ? styles.numbered : undefined,
    invalid ? styles.invalid : undefined,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} data-language={language}>
      <div className={styles.scroll} ref={box}>
        <div className={styles.stack}>
          {lines && (
            <div className={styles.colours} aria-hidden="true">
              {lines.map((tokens, index) => (
                <Line key={index} tokens={tokens} />
              ))}
            </div>
          )}
          <textarea
            {...rest}
            className={styles.input}
            value={shown}
            onChange={change}
            onKeyDown={keyDown}
            rows={rows}
            readOnly={readOnly}
            disabled={disabled}
            spellCheck={spellCheck}
            autoCapitalize={autoCapitalize}
            autoCorrect={autoCorrect}
            aria-invalid={ariaInvalid ?? (invalid || undefined)}
            aria-describedby={
              [describedBy, long ? noticeId : undefined].filter(Boolean).join(' ') || undefined
            }
          />
        </div>
      </div>
      {long && (
        <p id={noticeId} className={styles.notice}>
          This text is long, so it is shown without colours.
        </p>
      )}
    </div>
  );
}
