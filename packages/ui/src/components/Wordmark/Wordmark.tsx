import type { AnchorHTMLAttributes, ReactNode } from 'react';
import styles from './Wordmark.module.css';

export type WordmarkLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export interface WordmarkProps {
  /** The app's proper name, which assistive technology reads instead of the letters. */
  name: string;
  /** The letters drawn. The name in lower case with a dot after it (`shopper.`) when not given. */
  mark?: string;
  /** Where it goes: the app's home. Default `/`. */
  href?: string;
  /** How the link element is made, so a router's own link can be used (as `ButtonLink`'s). A plain `<a>` without it. */
  renderLink?: (props: WordmarkLinkProps) => ReactNode;
}

/**
 * Wordmark: an app's name as its mark and its link home, for the `brand` of `AppFrame` and `Header`. Every app of the suite has the same
 * one: lower case with a dot, in the design system's own face at its heaviest and drawn close, so that it reads as a mark and not as a
 * title. Presentational and RSC-safe.
 */
export function Wordmark({ name, mark, href = '/', renderLink }: WordmarkProps) {
  const letters = (
    <span className={styles.wordmark} aria-hidden>
      {mark ?? `${name.toLowerCase()}.`}
    </span>
  );
  const props = { href, className: styles.brand, 'aria-label': name };
  return renderLink ? (
    <>{renderLink({ ...props, children: letters })}</>
  ) : (
    <a {...props}>{letters}</a>
  );
}
