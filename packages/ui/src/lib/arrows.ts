/**
 * Where a key goes in a row of `count` that is one stop for Tab, from the one at `index`: the arrow keys round and round, Home and End to
 * the ends. `undefined` for any other key, and for one pressed with a modifier, which is the browser's or the app's.
 */
export function indexAfterKey(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>,
  index: number,
  count: number,
  vertical = false,
): number | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey || count === 0) return undefined;
  const { key } = event;
  if (key === 'ArrowRight' || (vertical && key === 'ArrowDown')) return (index + 1) % count;
  if (key === 'ArrowLeft' || (vertical && key === 'ArrowUp')) return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
}
