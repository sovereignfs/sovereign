'use client';

import { useRef, type AnchorHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { Icon } from '../Icon/Icon';
import { usePublishShellChromeHeight } from '../../hooks/usePublishShellChromeHeight';
import styles from './MobileFooter.module.css';

export interface FooterIcon {
  icon: ReactNode;
  label: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
}

/** Props for a consumer's own link element (Next's `<Link>`): every one is to be passed on. */
export type FooterLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export interface MobileFooterProps extends HTMLAttributes<HTMLElement> {
  /** Opens what the centered button opens: the apps by default, or what `launcherLabel` names (an app's own drawer).
   * Always rendered as the centered slot. */
  onOpenApps: () => void;
  /** The centered button's name, read by assistive technology: "Apps" when not given. An app whose middle button opens
   * something of its own (its lists, say) names it here, with `launcherIcon` to match. */
  launcherLabel?: string;
  /** Custom launcher icon (e.g. a plugin-supplied image). Defaults to a
   * generic grid icon. */
  launcherIcon?: ReactNode;
  /** Whether the launcher's own drawer is currently open (applies the
   * pressed/active visual state). */
  launcherOpen?: boolean;
  /** 1 or 2 icons rendered to the left of the centered launcher. */
  leftIcons: FooterIcon[];
  /** 1 or 2 icons rendered to the right of the centered launcher. Must match
   * `leftIcons.length` — the launcher stays visually centered, so a mismatch
   * is flagged (dev-mode only, never thrown) rather than silently allowed. */
  rightIcons: FooterIcon[];
  /** How an icon with an `href` is made, so that a router's own link is used and the page is not loaded again. A plain `<a>`
   * without it. */
  renderLink?: (item: FooterIcon, props: FooterLinkProps) => ReactNode;
}

function FooterNavItem({
  item,
  renderLink,
}: {
  item: FooterIcon;
  renderLink: MobileFooterProps['renderLink'];
}) {
  const { icon, label, href, onClick, active } = item;
  const className = [styles.navItem, active ? styles.navItemActive : ''].filter(Boolean).join(' ');
  if (href) {
    const props: FooterLinkProps = {
      href,
      className,
      'aria-label': label,
      'aria-current': active ? 'page' : undefined,
    };
    return renderLink ? (
      <>{renderLink(item, { ...props, children: icon })}</>
    ) : (
      <a {...props}>{icon}</a>
    );
  }
  return (
    <button type="button" className={className} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  );
}

/**
 * The mobile footer bar: a centered, fixed "Apps" launcher flanked by 1 or 2
 * overridable icons on each side (3 or 5 total, matching standard
 * iOS/Android bottom-nav conventions). Owns its own chrome — background,
 * border-top, safe-area-aware bottom padding, and a 768px max-width (so it
 * never stretches full-bleed if mounted outside an actual mobile viewport)
 * — matching the runtime shell's own mobile footer (MobileNav) exactly,
 * since this component is meant to replace that hand-rolled markup.
 * Presentational only — no data fetching; the consumer owns the
 * drawer/overlay `onOpenApps` opens. See RFC 0088 for the
 * immutable/overridable boundary this enforces.
 *
 * Self-measures its own rendered height and publishes it as
 * `--sv-shell-footer-height` on the shell root — see
 * `usePublishShellChromeHeight`'s own doc comment for why this exists (it's
 * what makes a self-rendered footer, the `shellConfig.mobileFooter: false`
 * pattern, correctly clear `Sheet`/`Drawer`/`Dialog` instead of being
 * overlapped by them).
 */
export function MobileFooter({
  onOpenApps,
  launcherIcon,
  launcherLabel = 'Apps',
  launcherOpen,
  leftIcons,
  rightIcons,
  renderLink,
  className,
  ...rest
}: MobileFooterProps) {
  if (process.env.NODE_ENV !== 'production' && leftIcons.length !== rightIcons.length) {
    console.error(
      `MobileFooter: leftIcons (${leftIcons.length}) and rightIcons (${rightIcons.length}) ` +
        'must have the same length so the launcher stays visually centered.',
    );
  }

  const navRef = useRef<HTMLElement>(null);
  usePublishShellChromeHeight(navRef, '--sv-shell-footer-height');

  const cls = [styles.footer, className].filter(Boolean).join(' ');
  const launcherClassName = [
    styles.navItem,
    styles.navItemApps,
    launcherOpen ? styles.navItemAppsOpen : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <nav {...rest} ref={navRef} className={cls} aria-label="App navigation">
      {leftIcons.map((item) => (
        <FooterNavItem key={item.label} item={item} renderLink={renderLink} />
      ))}
      <button
        type="button"
        className={launcherClassName}
        aria-label={launcherLabel}
        aria-expanded={launcherOpen}
        aria-haspopup="dialog"
        onClick={onOpenApps}
      >
        {launcherIcon ?? <Icon name="grid-2x2" size="md" aria-hidden />}
      </button>
      {rightIcons.map((item) => (
        <FooterNavItem key={item.label} item={item} renderLink={renderLink} />
      ))}
    </nav>
  );
}
