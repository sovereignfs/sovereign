/**
 * How the rich view draws the two things that are more than their element: an image, which shows only what the app says may be
 * loaded for it, and a list's item, which may have a box to tick.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { NodeViewConstructor } from 'prosemirror-view';
import styles from './MarkdownEditor.module.css';

/** The address to preview an image's source with, or nothing. */
export type ImageSource = (source: string) => string | null | undefined;

const classed = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string | undefined) => {
  const element = document.createElement(tag);
  element.className = className ?? '';
  return element;
};

/**
 * An image: the app's preview of its source, or where the app gives none, its description in place of it. The source itself is
 * never an address the page loads, so nothing is asked of an address the text names.
 */
function imageView(resolve: ImageSource | undefined): NodeViewConstructor {
  return (node: PMNode) => {
    const source = String(node.attrs.src);
    const alt = String(node.attrs.alt);
    const dom = classed('span', styles.image);
    const address = source ? resolve?.(source) : null;
    // What it was drawn from, for `imagesChanged`.
    dom.dataset.image = source;
    dom.dataset.address = address ?? '';
    if (address) {
      const picture = document.createElement('img');
      picture.alt = alt;
      if (node.attrs.title) picture.title = String(node.attrs.title);
      picture.src = address;
      dom.append(picture);
    } else {
      const missing = classed('span', styles.missing);
      missing.setAttribute('role', 'img');
      missing.setAttribute('aria-label', alt || 'Image without a description');
      missing.textContent = alt || 'Image';
      missing.title = source;
      dom.append(missing);
    }
    return { dom };
  };
}

/** Whether any image drawn in `root` would now be given another address. */
export function imagesChanged(root: Element, resolve: ImageSource | undefined): boolean {
  return Array.from(root.querySelectorAll<HTMLElement>('[data-image]')).some(({ dataset }) => {
    const source = dataset.image ?? '';
    return ((source && resolve?.(source)) || '') !== dataset.address;
  });
}

const itemView: NodeViewConstructor = (initial, view, position) => {
  let node = initial;
  const dom = document.createElement('li');
  let box: HTMLInputElement | undefined;
  let content: HTMLElement = dom;
  if (node.attrs.checked !== null) {
    dom.className = styles.task ?? '';
    box = classed('input', styles.box);
    box.type = 'checkbox';
    // The editor is one stop for Tab: Ctrl or Cmd with Enter ticks the item the caret is in.
    box.tabIndex = -1;
    box.setAttribute('aria-label', 'Done');
    box.contentEditable = 'false';
    box.checked = node.attrs.checked === true;
    box.disabled = !view.editable;
    box.addEventListener('change', () => {
      const at = position();
      if (at === undefined || !view.editable) return;
      const checked = box?.checked ?? false;
      view.dispatch(view.state.tr.setNodeMarkup(at, undefined, { ...node.attrs, checked }));
    });
    content = classed('div', styles.taskText);
    dom.append(box, content);
  }
  return {
    dom,
    contentDOM: content,
    update(next) {
      // A box added or removed is another shape: drawn afresh.
      if (next.type !== node.type || (next.attrs.checked === null) !== (box === undefined)) {
        return false;
      }
      node = next;
      if (box) box.checked = next.attrs.checked === true;
      return true;
    },
    stopEvent: (event) => event.target === box,
    ignoreMutation: (mutation) => mutation.target === box,
  };
};

export const nodeViews = (
  resolve: ImageSource | undefined,
): Record<string, NodeViewConstructor> => ({
  image: imageView(resolve),
  list_item: itemView,
});
