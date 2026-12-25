/** How it looks, as the person chose. Tokens in theme.css do the rest. */
export const MODES = ['auto', 'light', 'dark'] as const;
export type Mode = (typeof MODES)[number];
export const CORNERS = ['square', 'rounded'] as const;
export type Corners = (typeof CORNERS)[number];
export interface Look {
  readonly mode: Mode;
  readonly corners: Corners;
}

/** Puts it on the page. */
export function showLook({ mode, corners }: Look, page: HTMLElement = document.documentElement) {
  page.dataset.mode = mode;
  page.dataset.corners = corners;
}
