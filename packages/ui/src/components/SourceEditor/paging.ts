/**
 * Following the caret. `SourceEditor`'s field is as tall as its whole text, and a box around it scrolls. So the browser's own
 * "page" of the field would be all of it: where a key moves the caret by a page, the editor does, by as many lines as the box
 * shows. And the browser can look for the caret before the field has grown round it.
 */

/** Whether the browser would move the caret for this key: the Mac's page keys alone only scroll, which it does here already. */
export function movesByPage(
  event: { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
  platform: string,
): boolean {
  if (event.key !== 'PageUp' && event.key !== 'PageDown') return false;
  if (event.ctrlKey || event.metaKey) return false;
  return /Mac|iPhone|iPad|iPod/.test(platform) ? event.altKey || event.shiftKey : !event.altKey;
}

/**
 * Moves the caret about a boxful of lines up or down, holding its place in the line, and brings it into view. `copy` has a child
 * for each line, which says where that line is drawn; `box` is what scrolls.
 */
export function pageCaret(
  field: HTMLTextAreaElement,
  copy: Element,
  box: Element,
  down: boolean,
  extend: boolean,
): void {
  const backward = field.selectionDirection === 'backward';
  const caret = backward ? field.selectionStart : field.selectionEnd;
  const anchor = backward ? field.selectionEnd : field.selectionStart;
  const lines = field.value.split('\n');
  const before = field.value.slice(0, caret).split('\n');
  const row = before.length - 1;
  const column = before[row]?.length ?? 0;
  const top = (index: number) => copy.children[index]?.getBoundingClientRect().top ?? 0;

  const height = Math.min(box.clientHeight, window.innerHeight);
  const step = down ? 1 : -1;
  const from = top(row);
  let target = row;
  while (lines[target + step] !== undefined && Math.abs(top(target + step) - from) < height) {
    target += step;
  }
  // A line taller than the box is passed one at a time.
  if (target === row && lines[row + step] !== undefined) target = row + step;

  let to: number;
  if (target === row) to = down ? field.value.length : 0;
  else {
    to = Math.min(column, lines[target]?.length ?? 0);
    for (let i = 0; i < target; i++) to += (lines[i]?.length ?? 0) + 1;
  }
  const held = extend ? anchor : to;
  field.setSelectionRange(
    Math.min(held, to),
    Math.max(held, to),
    to < held ? 'backward' : 'forward',
  );
  box.scrollTop += top(target) - from;
  copy.children[target]?.scrollIntoView?.({ block: 'nearest' });
}

/** Brings the line the caret is in into view, when the box's field has the focus and the line is one the box can hold. */
export function showCaret(box: Element): void {
  const field = box.querySelector('textarea');
  const copy = field?.previousElementSibling;
  if (!field || !copy || document.activeElement !== field) return;
  const row = field.value.slice(0, field.selectionEnd).split('\n').length - 1;
  const line = copy.children[row];
  // In a line taller than the box the browser knows better where the caret is.
  if (!line || line.getBoundingClientRect().height > box.clientHeight) return;
  line.scrollIntoView?.({ block: 'nearest' });
}
