'use client';

import { useRef, useState } from 'react';
import type { Command, EditorState } from 'prosemirror-state';
import { describeMarkdownIssue, type MarkdownRoundTrip } from '../../markdown/check';
import { Button } from '../Button/Button';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { SourceEditor } from '../SourceEditor/SourceEditor';
import { linkAt, insertImage, setLink } from './commands';
import { ImageDialog, LinkDialog } from './Dialogs';
import type { ImageSource } from './nodeViews';
import { RichView, type RichHandle } from './RichView';
import { Toolbar } from './Toolbar';
import styles from './MarkdownEditor.module.css';

export type { ImageSource } from './nodeViews';
export type MarkdownEditorView = 'rich' | 'markdown';

export interface MarkdownEditorProps {
  /** The text, with whatever line breaks it has. Give it with `onChange`, or use `defaultValue`. */
  value?: string;
  defaultValue?: string;
  /** The whole new text after the person changed it. What they did not touch keeps its bytes. */
  onChange?: (value: string) => void;
  /** What the text is called, for both views. */
  'aria-label': string;
  /** The view shown. Left out, the editor keeps it, from `defaultView` (the rich one). */
  view?: MarkdownEditorView;
  defaultView?: MarkdownEditorView;
  onViewChange?: (view: MarkdownEditorView) => void;
  /**
   * The address to preview an image with, for the source the text gives it, such as a path relative to the file. Without an
   * address the image's description is shown and nothing is loaded. Give the same address for the same source: a new function
   * that answers otherwise draws the images again.
   */
  imageSrc?: ImageSource;
  readOnly?: boolean;
  'aria-describedby'?: string;
  className?: string;
}

const VIEWS = [
  { value: 'rich', label: 'Rich' },
  { value: 'markdown', label: 'Markdown' },
] as const;

const SHOWN_ISSUES = 3;

/**
 * MarkdownEditor — a rich view and a Markdown view of one text, switched at any time. The text is what is edited: the rich view
 * reads it when shown and writes it only when the person changes something there. A text the rich view cannot hold byte for byte
 * (`checkMarkdownRoundTrip`) is shown there read only, with the reason, and edited in the Markdown view. No one loses a byte
 * they did not touch.
 *
 * Nothing of a text runs or is fetched: raw HTML is shown as text, a link is not followed, and an image shows only what
 * `imageSrc` gives for it.
 */
export function MarkdownEditor({
  value,
  defaultValue,
  onChange,
  view,
  defaultView = 'rich',
  onViewChange,
  imageSrc,
  readOnly = false,
  'aria-label': label,
  'aria-describedby': describedBy,
  className,
}: MarkdownEditorProps) {
  const [own, setOwn] = useState(defaultValue ?? '');
  const text = value ?? own;
  const [ownView, setOwnView] = useState(defaultView);
  const shown = view ?? ownView;
  const [check, setCheck] = useState<MarkdownRoundTrip>();
  const [state, setState] = useState<EditorState>();
  // A dialog keeps the state it was opened on: its places in the text are that document's.
  const [dialog, setDialog] = useState<{ kind: 'link' | 'image'; state: EditorState }>();
  const rich = useRef<RichHandle | null>(null);

  const change = (next: string) => {
    setOwn(next);
    onChange?.(next);
  };
  const show = (next: MarkdownEditorView) => {
    setOwnView(next);
    onViewChange?.(next);
  };
  const editing = shown === 'rich' && !readOnly && check?.editable === true;
  const open = (kind: 'link' | 'image') => {
    const current = rich.current?.state();
    if (current) setDialog({ kind, state: current });
  };
  const openLink = () => open('link');
  /** Does a dialog's work, unless the app has replaced the text since the dialog was opened. */
  const apply = (command: Command) => {
    const opened = dialog?.state.doc;
    setDialog(undefined);
    if (opened && rich.current?.state()?.doc === opened) rich.current.run(command);
  };
  const rest = (check?.issues.length ?? 0) - SHOWN_ISSUES;

  return (
    <div className={[styles.root, className].filter(Boolean).join(' ')}>
      <div className={styles.bar}>
        <SegmentedControl
          aria-label="View"
          size="sm"
          value={shown}
          onChange={show}
          options={[...VIEWS]}
        />
        {editing && state && (
          <Toolbar
            state={state}
            run={(command) => rich.current?.run(command)}
            onLink={openLink}
            onImage={() => open('image')}
          />
        )}
      </div>
      {shown === 'rich' ? (
        <>
          {check && !check.editable && (
            <div className={styles.refused} role="status">
              <p>
                {readOnly
                  ? 'The rich view would change this text.'
                  : 'Shown read only: the rich view would change this text.'}
              </p>
              <ul>
                {check.issues.slice(0, SHOWN_ISSUES).map((issue) => (
                  <li key={`${issue.reason}-${issue.line}`}>{describeMarkdownIssue(issue)}</li>
                ))}
              </ul>
              {rest > 0 && <p>And {rest} more.</p>}
              {!readOnly && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => show('markdown')}
                >
                  Edit as Markdown
                </Button>
              )}
            </div>
          )}
          <RichView
            text={text}
            readOnly={readOnly}
            label={label}
            describedBy={describedBy}
            imageSrc={imageSrc}
            handle={rich}
            onChange={change}
            onOpen={setCheck}
            onState={setState}
            onLink={openLink}
          />
        </>
      ) : (
        <SourceEditor
          className={styles.source}
          aria-label={label}
          aria-describedby={describedBy}
          language="markdown"
          value={text}
          onChange={change}
          readOnly={readOnly}
        />
      )}
      {dialog?.kind === 'link' && (
        <LinkDialog
          link={linkAt(dialog.state)}
          onClose={() => setDialog(undefined)}
          onApply={(href, title, words) => apply(setLink(linkAt(dialog.state), href, title, words))}
        />
      )}
      {dialog?.kind === 'image' && (
        <ImageDialog
          onClose={() => setDialog(undefined)}
          onApply={(src, alt, title) => apply(insertImage(src, alt, title))}
        />
      )}
    </div>
  );
}
