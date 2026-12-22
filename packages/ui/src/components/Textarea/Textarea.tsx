'use client';

import { useLayoutEffect, useRef } from 'react';
import type { TextareaHTMLAttributes } from 'react';
import styles from './Textarea.module.css';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Grows the field's own height to fit its content as it's typed, instead
   *  of scrolling internally or leaving the user to drag-resize — e.g. an
   *  editable title that should read as a heading, not a fixed-size form
   *  field. Disables manual resize (`resize: none`) since a height driven by
   *  content and a user-draggable height would fight each other. `rows` is
   *  still honoured as the starting/minimum height. The height is fitted
   *  again whenever the field's width changes too (a layout that settles
   *  after the first paint, a sidebar folding away, a rotated phone), since
   *  the same text wraps to a different number of lines; where there is no
   *  `ResizeObserver` it is fitted only when the value changes. */
  autoGrow?: boolean;
  /** With no box of its own, filling the area it is in: a page that is one text to write. */
  bare?: boolean;
}

/** Sets the field's height to what its text needs at its current width. */
function fitHeight(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

/**
 * Textarea — the primitive multi-line text field. Presentational and
 * RSC-safe unless `autoGrow` is used (client-only, needs a layout
 * measurement). Forwards all native textarea props to the underlying
 * `<textarea>`. Styling references `--sv-*` tokens via CSS Modules; there
 * are no hardcoded values.
 */
export function Textarea({
  className,
  rows = 4,
  autoGrow = false,
  bare = false,
  ...rest
}: TextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!autoGrow || !el) return;
    fitHeight(el);
  }, [autoGrow, rest.value, rest.defaultValue]);

  // A height measured at one width is wrong at another: a page first laid out
  // at another width (a phone drawn as a desktop until its viewport is known)
  // would keep the height of a sliver. So the height is fitted again whenever
  // the width changes. Only the width: fitting sets the height, which the
  // observer reports too, at the same width, so it cannot loop. The first
  // report is always acted on, since the width may have changed between the
  // measurement above and the observer's first look.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!autoGrow || !el || typeof ResizeObserver === 'undefined') return;
    let lastWidth: number | undefined;
    const observer = new ResizeObserver((entries) => {
      for (const { contentRect } of entries) {
        if (contentRect.width === lastWidth) continue;
        lastWidth = contentRect.width;
        fitHeight(el);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [autoGrow]);

  const classes = [
    styles.textarea,
    bare && styles.bare,
    autoGrow && styles.textareaAutoGrow,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <textarea ref={ref} rows={rows} className={classes} {...rest} />;
}
