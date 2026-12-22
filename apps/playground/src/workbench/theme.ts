export type Theme = 'light' | 'dark';
export const THEME_KEY = 'playground-theme';

/** Sets the theme before the first paint, in the workbench and in the screen it frames: the choice, or else the system's. */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem('${THEME_KEY}')}catch(e){}if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t})();`;

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

/** Paints this document and keeps the choice, which the framed screen hears as a `storage` event. */
export function chooseTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked: the choice is this document's alone.
  }
}
