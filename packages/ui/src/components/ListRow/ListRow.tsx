import type { HTMLAttributes, ReactNode } from 'react';
import styles from './ListRow.module.css';

export interface ListProps extends HTMLAttributes<HTMLUListElement> {
  /** `ListRow`s. */
  children?: ReactNode;
}

/** List: a framed list of `ListRow`s, with a line between them. */
export function List({ className, children, ...rest }: ListProps) {
  return (
    <ul className={[styles.list, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </ul>
  );
}

export interface ListRowProps extends Omit<HTMLAttributes<HTMLLIElement>, 'title'> {
  /** An icon, a picture or an avatar before the text. */
  leading?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons, links or a badge at the end of the row; under the text where there is no room beside it. */
  actions?: ReactNode;
  /** Cuts the description to one line, for an address or a path. Default: `false`, it wraps. */
  truncate?: boolean;
}

/**
 * ListRow: one thing in a `List`, with what can be done to it. For a row that is itself one button, as in a menu of settings,
 * use `Item`; for one that is ticked, `CheckableListRow`.
 */
export function ListRow({
  leading,
  title,
  description,
  actions,
  truncate = false,
  className,
  ...rest
}: ListRowProps) {
  return (
    <li className={[styles.row, className].filter(Boolean).join(' ')} {...rest}>
      <div className={styles.main}>
        {leading ? <span className={styles.leading}>{leading}</span> : null}
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          {description ? (
            <span
              className={[styles.description, truncate && styles.truncate]
                .filter(Boolean)
                .join(' ')}
            >
              {description}
            </span>
          ) : null}
        </span>
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </li>
  );
}
