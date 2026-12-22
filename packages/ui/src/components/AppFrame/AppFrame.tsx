'use client';

import { type ReactNode, useRef, useState } from 'react';
import { useViewportIsMobile } from '../../hooks/useIsMobile';
import { usePublishShellChromeHeight } from '../../hooks/usePublishShellChromeHeight';
import { AppSidebar, type AppSidebarBlock, type AppSidebarProps } from '../AppSidebar/AppSidebar';
import { useAppSidebar } from '../AppSidebar/useAppSidebar';
import type { SidebarState } from '../AppSidebar/sidebar-state';
import { Drawer } from '../Drawer/Drawer';
import { Header } from '../Header/Header';
import { Icon } from '../Icon/Icon';
import { MobileFooter, type MobileFooterProps } from '../MobileFooter/MobileFooter';
import { MobileHeader } from '../MobileHeader/MobileHeader';
import styles from './AppFrame.module.css';

/** The phone's footer: `MobileFooter`'s icons and middle button. Without `onOpenApps`, the middle button opens the navigation drawer. */
export type AppFrameFooter = Omit<MobileFooterProps, 'onOpenApps' | 'launcherOpen'> & {
  onOpenApps?: () => void;
  launcherOpen?: boolean;
};

/** A second column of navigation, such as the lists of the place the person is in. */
export interface AppFrameSecondary {
  /** Its accessible name. */
  label: string;
  /** What is in it, padded by itself. As a function it is given `close`, to be called when something is chosen: it closes the
   * phone's drawer, and does nothing on a wide screen. */
  content: ReactNode | ((close: () => void) => ReactNode);
}

export interface AppFrameLabels {
  /** The header's sidebar button, when it hides the sidebar. */
  hideSidebar: string;
  /** The header's sidebar button, when it shows the sidebar again. */
  showSidebar: string;
  /** The phone header's button that opens the navigation drawer. */
  openNavigation: string;
}

const LABELS: AppFrameLabels = {
  hideSidebar: 'Hide the sidebar',
  showSidebar: 'Show the sidebar',
  openNavigation: 'Open the navigation',
};

export interface AppFrameProps {
  /** The app's id: its sidebar's choices are kept on the device under it. */
  appId: string;
  /** The app's name: the navigation's accessible name and the header's home for assistive technology. */
  name: string;
  /** The app's wordmark, already a link home. Drawn in the header on every screen. */
  brand: ReactNode;
  /** @deprecated Not used, and can be left out: the sidebar is remembered for the app as a whole. */
  pageKind?: string;
  /** How the sidebar is shown until a person chooses. `full` by default. */
  defaultSidebar?: SidebarState;
  /** The value of the cookie `sv.sidebar.<appId>`, read by the server: a page load is then drawn with the sidebar as it was left. Without
   * it the server draws the default and the sidebar is seen to change. */
  sidebarCookie?: string | undefined;
  /** The sidebar's blocks, which the phone's drawer shows too. */
  blocks: AppSidebarBlock[];
  renderLink?: AppSidebarProps['renderLink'];
  /** Under the sidebar's blocks. */
  sidebarFooter?: ReactNode;
  /** The suite's launcher, the bell and the avatar menu: each drawn only when given, in that order. On a phone there is no launcher. */
  launcher?: ReactNode;
  notifications?: ReactNode;
  avatarMenu?: ReactNode;
  /** The phone's footer. Omit for none. */
  footer?: AppFrameFooter;
  /** A column between the sidebar and the content on a wide screen; on a phone it is in the drawer, under the sidebar's blocks. */
  secondary?: AppFrameSecondary;
  /** The right column (an item, a card): beside the content on a wide screen, over it on a phone. */
  detail?: ReactNode;
  /** The frame's own words; English by default. */
  labels?: Partial<AppFrameLabels>;
  /** Where the header's home is when no `brand` link is followed (core's badge falls back to it). `/` by default. */
  homeHref?: string;
  children: ReactNode;
}

/**
 * AppFrame — the frame of every app's signed-in page: on a wide screen `Header`, `AppSidebar`, the content and an optional right
 * column; on a phone `MobileHeader`, the content, `MobileFooter` and a `Drawer` with the sidebar's blocks and, under them, the
 * `secondary` column a wide screen has beside the sidebar. Only what is drawn
 * differs by the screen: the routes, the blocks and what each row opens are the same, and nothing here changes an address.
 *
 * It is the shell root (`#sv-app-shell`) that overlays portal into, and it publishes the header's and the footer's heights
 * (`--sv-shell-header-height`, `--sv-shell-footer-height`) so that dialogs, drawers, toasts and a floating button clear them, as
 * Tusk's and Shopper's own frames did.
 */
export function AppFrame({
  appId,
  name,
  brand,
  defaultSidebar = 'full',
  sidebarCookie,
  blocks,
  renderLink,
  sidebarFooter,
  launcher,
  notifications,
  avatarMenu,
  footer,
  secondary,
  detail,
  labels,
  homeHref = '/',
  children,
}: AppFrameProps) {
  const words = { ...LABELS, ...labels };
  // Null until the client has read the viewport: the server and the first render then send both the wide screen's chrome and the
  // phone's, each hidden by the stylesheet at the other width, so that the first paint is right with no script. Once the width is
  // known only that width's chrome is drawn, and it follows the viewport from then on.
  const mobile = useViewportIsMobile();
  const phone = mobile !== false;
  const wide = mobile !== true;
  const wideOnly = mobile === null ? styles.wideOnly : undefined;
  const phoneOnly = mobile === null ? styles.phoneOnly : undefined;
  const sidebar = useAppSidebar(appId, undefined, defaultSidebar, sidebarCookie);
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = () => setNavOpen(false);
  const beside = secondary
    ? typeof secondary.content === 'function'
      ? secondary.content(closeNav)
      : secondary.content
    : null;

  const hidden = sidebar.state === 'hidden';
  const sidebarButton = (
    <button
      type="button"
      className={styles.toggle}
      aria-label={hidden ? words.showSidebar : words.hideSidebar}
      aria-expanded={!hidden}
      onClick={sidebar.toggleHidden}
    >
      <Icon name="menu" size="lg" aria-hidden />
    </button>
  );
  const menuButton = (
    <button
      type="button"
      className={styles.toggle}
      aria-label={words.openNavigation}
      aria-haspopup="dialog"
      aria-expanded={navOpen}
      onClick={() => setNavOpen(true)}
    >
      <Icon name="menu" size="lg" aria-hidden />
    </button>
  );

  return (
    <div id="sv-app-shell" className={styles.shell}>
      {phone ? (
        <MobileHeader
          className={[styles.mobileHeader, phoneOnly].filter(Boolean).join(' ')}
          logo={
            <span className={styles.lead}>
              {menuButton}
              {brand}
            </span>
          }
          bell={notifications ?? null}
          avatarMenu={avatarMenu ?? null}
        />
      ) : null}
      {wide ? (
        <HeaderRow className={wideOnly}>
          <Header
            instanceName={name}
            homeHref={homeHref}
            brand={brand}
            leading={sidebarButton}
            launcher={launcher}
            notifications={notifications}
            avatarMenu={avatarMenu}
          />
        </HeaderRow>
      ) : null}
      <div className={styles.main}>
        {wide && (
          <AppSidebar
            aria-label={name}
            blocks={blocks}
            state={sidebar.state}
            {...(wideOnly ? { className: wideOnly } : {})}
            onToggleRail={sidebar.toggleRail}
            footer={sidebarFooter}
            {...(renderLink ? { renderLink } : {})}
          />
        )}
        {wide && secondary ? (
          <section
            className={[styles.secondary, wideOnly].filter(Boolean).join(' ')}
            aria-label={secondary.label}
          >
            {beside}
          </section>
        ) : null}
        <div className={[styles.content, detail ? styles.covered : ''].filter(Boolean).join(' ')}>
          {children}
        </div>
        {detail ? <aside className={styles.detail}>{detail}</aside> : null}
      </div>
      {phone && footer ? (
        <MobileFooter
          {...footer}
          {...(phoneOnly
            ? { className: [phoneOnly, footer.className].filter(Boolean).join(' ') }
            : {})}
          onOpenApps={footer.onOpenApps ?? (() => setNavOpen(true))}
          launcherOpen={footer.onOpenApps ? footer.launcherOpen : navOpen}
        />
      ) : null}
      {mobile === true ? (
        <Drawer open={navOpen} onClose={closeNav} aria-label={name} snapHeight="half">
          <AppSidebar
            aria-label={name}
            blocks={blocks}
            state="full"
            placement="drawer"
            footer={sidebarFooter}
            onNavigate={closeNav}
            {...(renderLink ? { renderLink } : {})}
          />
          {secondary ? (
            <section className={styles.secondaryInDrawer} aria-label={secondary.label}>
              {beside}
            </section>
          ) : null}
        </Drawer>
      ) : null}
    </div>
  );
}

/** The wide screen's header row, publishing its height while it is drawn and taking it back when the phone's header replaces it. */
function HeaderRow({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePublishShellChromeHeight(ref, '--sv-shell-header-height');
  return (
    <div ref={ref} className={[styles.headerRow, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}
