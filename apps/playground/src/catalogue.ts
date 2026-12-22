/** What the playground can show. Kept apart from the screens, so that the toolbar does not load them. */

export const SCREEN_LIST = [
  { id: 'base', label: 'Base' },
  { id: 'list', label: 'List' },
  { id: 'settings', label: 'Settings' },
  { id: 'columns', label: 'Lists beside the page' },
  { id: 'area', label: 'Full area' },
  { id: 'form', label: 'Form' },
  { id: 'table', label: 'Table' },
  { id: 'controls', label: 'Controls' },
] as const;
export type ScreenId = (typeof SCREEN_LIST)[number]['id'];

/** Every screen shows every state: they are where a layout breaks. */
export const STATE_LIST = [
  { id: 'typical', label: 'Typical' },
  { id: 'empty', label: 'Empty' },
  { id: 'loading', label: 'Loading' },
  { id: 'error', label: 'Error' },
  { id: 'long', label: 'Long text' },
  { id: 'many', label: 'Many items' },
] as const;
export type StateId = (typeof STATE_LIST)[number]['id'];

/** The frame is given a real width, so that media queries and `useIsMobile` answer as they would on that screen. */
export const WIDTH_LIST = [
  { id: 'desktop', label: 'Desktop', px: null },
  { id: 'tablet', label: 'Tablet', px: 834 },
  { id: 'phone', label: 'Phone', px: 390 },
] as const;
export type WidthId = (typeof WIDTH_LIST)[number]['id'];

export const isScreenId = (value: unknown): value is ScreenId =>
  SCREEN_LIST.some((each) => each.id === value);
export const readState = (value: unknown): StateId =>
  STATE_LIST.find((each) => each.id === value)?.id ?? 'typical';
export const readWidth = (value: unknown): WidthId =>
  WIDTH_LIST.find((each) => each.id === value)?.id ?? 'desktop';

/** The address of a screen alone, and what such an address shows (`null` when it is not one). */
export const addressOf = (screen: ScreenId, state: StateId) => `/screens/${screen}?state=${state}`;
export function viewAt(address: { pathname: string; search: string }) {
  const screen = /^\/screens\/([^/]+)\/?$/.exec(address.pathname)?.[1];
  if (!isScreenId(screen)) return null;
  return { screen, state: readState(new URLSearchParams(address.search).get('state')) };
}
