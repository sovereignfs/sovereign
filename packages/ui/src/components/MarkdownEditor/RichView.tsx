'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { EditorState, type Command } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { openMarkdown, writeMarkdown, type MarkdownFormat } from '../../markdown/check';
import type { MarkdownRoundTrip } from '../../markdown/check';
import { imagesChanged, nodeViews, type ImageSource } from './nodeViews';
import { plugins } from './plugins';
import styles from './MarkdownEditor.module.css';

export interface RichHandle {
  /** Does a command to the document, and gives the view the focus. */
  run(command: Command): void;
  state(): EditorState | undefined;
}

export interface RichViewProps {
  text: string;
  readOnly: boolean;
  label: string;
  describedBy?: string;
  imageSrc?: ImageSource;
  handle: { current: RichHandle | null };
  /** The text after the person changed the document. */
  onChange: (text: string) => void;
  /** What the check said of a text as it was read. */
  onOpen: (result: MarkdownRoundTrip) => void;
  /** The state after each change of it, for the toolbar. */
  onState: (state: EditorState) => void;
  onLink: () => void;
}

/**
 * Pasted HTML without its style sheets, none of which Markdown can say: parsing one is refused, and reported, under a policy
 * that lets no other source's styles into the page.
 */
const withoutStyleSheets = (html: string) =>
  html.replace(/<style[\s/>][^]*?(?:<\/style\s*>|$)/gi, '');

/** A link is part of the text here: it is not followed, by pointer or by key. */
function keepLinks(_view: EditorView, event: Event): boolean {
  if ((event.target as Element | null)?.closest?.('a')) event.preventDefault();
  return false;
}

/**
 * The rich view: a ProseMirror view of the document read from the text. It writes the text only when the person changes the
 * document, and takes a text the app sets anew.
 */
export function RichView(props: RichViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // The props as they are now, for what the view calls later.
  const latest = useRef(props);
  // The text as it was last read or written here, its bytes' form, and whether the check let it be edited.
  const made = useRef<string | null>(null);
  const format = useRef<MarkdownFormat>({ mark: false, ending: '\n' });
  const allowed = useRef(false);
  const taking = useRef<((text: string) => void) | null>(null);

  useLayoutEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const editable = () => allowed.current && !latest.current.readOnly;
    const read = (text: string) => {
      const opened = openMarkdown(text);
      made.current = text;
      format.current = opened.format;
      allowed.current = opened.editable;
      latest.current.onOpen(opened);
      return EditorState.create({
        doc: opened.doc,
        plugins: plugins({ link: () => latest.current.onLink() }),
      });
    };
    const created = new EditorView(element, {
      state: read(latest.current.text),
      editable,
      attributes: (): Record<string, string> => {
        const { label, describedBy } = latest.current;
        return {
          class: styles.content ?? '',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': label,
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
          // A text only read can still be reached, to be read and scrolled by keyboard.
          ...(editable() ? {} : { 'aria-readonly': 'true', tabindex: '0' }),
        };
      },
      // The app's function as it is now: another one draws nothing again by itself.
      nodeViews: nodeViews((source) => latest.current.imageSrc?.(source)),
      handleDOMEvents: { click: keepLinks, auxclick: keepLinks },
      transformPastedHTML: withoutStyleSheets,
      dispatchTransaction(transaction) {
        const before = created.state.doc;
        const next = created.state.apply(transaction);
        created.updateState(next);
        if (next.doc !== before) {
          const text = writeMarkdown(next.doc, format.current);
          if (text !== made.current) {
            made.current = text;
            latest.current.onChange(text);
          }
        }
        latest.current.onState(next);
      },
    });
    view.current = created;
    latest.current.onState(created.state);
    latest.current.handle.current = {
      run(command) {
        if (!editable()) return;
        command(created.state, (transaction) => created.dispatch(transaction), created);
        created.focus();
      },
      state: () => created.state,
    };
    // The app's text, taken when it is not the one read or written here.
    const take = (text: string) => {
      if (text === made.current) return;
      created.updateState(read(text));
      latest.current.onState(created.state);
    };
    taking.current = take;
    return () => {
      view.current = null;
      latest.current.handle.current = null;
      taking.current = null;
      created.destroy();
    };
  }, []);

  useLayoutEffect(() => {
    taking.current?.(props.text);
  }, [props.text]);

  // What the view reads from its props is read again when they change.
  useLayoutEffect(() => {
    view.current?.setProps({});
  }, [props.readOnly, props.label, props.describedBy]);
  useEffect(() => {
    if (!host.current || !imagesChanged(host.current, props.imageSrc)) return;
    view.current?.setProps({
      nodeViews: nodeViews((source) => latest.current.imageSrc?.(source)),
    });
  }, [props.imageSrc]);

  // Boxes to tick are drawn able or not: drawn again when the view's being editable changes.
  useEffect(() => {
    const boxes = host.current?.querySelectorAll<HTMLInputElement>(`.${styles.box ?? 'box'}`);
    boxes?.forEach((box) => {
      box.disabled = !view.current?.editable;
    });
  });

  return <div ref={host} className={styles.surface} />;
}
