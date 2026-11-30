/** What jsdom lacks that ProseMirror asks of a page: where text is drawn. Nothing is drawn, so it is nowhere. */
export function drawNothing(): void {
  const box = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
  const rects = Object.assign([box], { item: () => box }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => box;
  Range.prototype.getClientRects = () => rects;
  (Text.prototype as unknown as Element).getClientRects = () => rects;
  Element.prototype.scrollIntoView = () => {};
  document.elementFromPoint = () => null;
  // What ProseMirror makes of a paste, which jsdom has no event for.
  Object.assign(globalThis, { ClipboardEvent: class extends Event {} });
}
