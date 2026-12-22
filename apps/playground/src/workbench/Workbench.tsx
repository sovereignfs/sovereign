'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ButtonLink, Row, SegmentedControl, Select } from '@sovereignfs/ui';
import {
  SCREEN_LIST,
  STATE_LIST,
  WIDTH_LIST,
  addressOf,
  isScreenId,
  readState,
  readWidth,
  type ScreenId,
  type StateId,
  type WidthId,
  viewAt,
} from '../catalogue';
import { MOVED, type ScreenWindow } from './Navigator';
import { chooseTheme, currentTheme, type Theme } from './theme';
import styles from './Workbench.module.css';

interface View {
  screen: ScreenId;
  state: StateId;
  width: WidthId;
}

/** What the address names, in the workbench; the page itself (which says there is no such screen) when it names none. */
export function Workbench({ children }: { children: ReactNode }) {
  const { screen } = useParams();
  const search = useSearchParams();
  if (!isScreenId(screen)) return children;
  return (
    <>
      <Bench
        screen={screen}
        state={readState(search.get('state'))}
        width={readWidth(search.get('width'))}
      />
      {children}
    </>
  );
}

/**
 * The toolbar, and the chosen screen in a frame of its own. A frame and not a narrow box: the design system asks the window how wide it is,
 * so only a window of that width shows what a phone shows.
 */
function Bench(view: View) {
  const { screen, state, width } = view;
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => setTheme(currentTheme()), []);

  const addressWith = (change: Partial<View>) => {
    const next = { ...view, ...change };
    return `/${next.screen}?state=${next.state}&width=${next.width}`;
  };
  const go = (change: Partial<View>) => router.push(addressWith(change));

  // The framed page follows the toolbar here, and the toolbar follows the page when one of its links is followed (`MOVED`, and `onLoad` for a page load). Its first
  // address is the element's; later ones are given to its window only when it is somewhere else, so that neither loads it twice.
  const src = addressOf(screen, state);
  const [first] = useState(src);
  useEffect(() => {
    const framed: ScreenWindow | null | undefined = frame.current?.contentWindow;
    const shown = framed?.location;
    if (!shown || !viewAt(shown) || shown.pathname + shown.search === src) return;
    if (framed.playgroundGo) framed.playgroundGo(src);
    else shown.replace(src);
  }, [src]);
  const followPage = () => {
    const shown = frame.current?.contentWindow?.location;
    const at = shown && viewAt(shown);
    if (at && (at.screen !== screen || at.state !== state)) router.replace(addressWith(at));
  };

  // The listener is made once and calls the function of the latest render.
  const follow = useRef(followPage);
  useEffect(() => {
    follow.current = followPage;
  });
  useEffect(() => {
    const moved = () => follow.current();
    window.addEventListener(MOVED, moved);
    return () => window.removeEventListener(MOVED, moved);
  }, []);

  const px = WIDTH_LIST.find((each) => each.id === width)?.px;
  return (
    <div className={styles.workbench}>
      <header className={styles.toolbar} aria-label="Playground">
        <Row wrap={false}>
          <Select
            size="sm"
            aria-label="Screen"
            value={screen}
            onChange={(event) => go({ screen: event.target.value as ScreenId })}
          >
            {SCREEN_LIST.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            size="sm"
            aria-label="State"
            value={state}
            onChange={(event) => go({ state: event.target.value as StateId })}
          >
            {STATE_LIST.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </Row>
        <Row>
          <SegmentedControl
            size="sm"
            aria-label="Width"
            value={width}
            onChange={(next: WidthId) => go({ width: next })}
            options={WIDTH_LIST.map(({ id, label }) => ({ value: id, label }))}
          />
          <SegmentedControl
            size="sm"
            aria-label="Theme"
            value={theme ?? 'light'}
            onChange={(next: Theme) => {
              setTheme(next);
              chooseTheme(next);
            }}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <ButtonLink size="sm" variant="secondary" href={src} target="_blank">
            Open alone
          </ButtonLink>
        </Row>
      </header>
      <div className={styles.stage}>
        <iframe
          ref={frame}
          title="Screen"
          src={first}
          onLoad={followPage}
          className={styles.frame}
          style={px ? { width: px } : undefined}
        />
      </div>
    </div>
  );
}
