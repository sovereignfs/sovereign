import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { Row } from '../Row/Row';
import styles from './Section.module.css';

export interface SectionProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** The section's heading, which also names it to a screen reader. */
  title: ReactNode;
  /** A line under the heading, in muted text. */
  description?: ReactNode;
  /** A control for the whole section, at the far side of its heading. */
  action?: ReactNode;
  /** A line above it, for sections that follow each other on a page. Default: `false`. */
  divided?: boolean;
  /** Default `2`, for a section of a page. Only the tag changes, not the look. */
  headingLevel?: 2 | 3 | 4;
  children?: ReactNode;
}

const HEADING_TAG = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

/** Section: a titled part of a page or a card, its content spaced under the heading. */
export function Section({
  title,
  description,
  action,
  divided = false,
  headingLevel = 2,
  className,
  children,
  ...rest
}: SectionProps) {
  const titleId = useId();
  const Heading = HEADING_TAG[headingLevel];
  const heading = (
    <Heading id={titleId} className={styles.title}>
      {title}
    </Heading>
  );
  const cls = [styles.section, divided && styles.divided, className].filter(Boolean).join(' ');
  const head = action ? (
    <Row justify="between" gap="md">
      {heading}
      {action}
    </Row>
  ) : (
    heading
  );
  return (
    <section aria-labelledby={titleId} className={cls} {...rest}>
      {description ? (
        <div className={styles.head}>
          {head}
          <p className={styles.description}>{description}</p>
        </div>
      ) : (
        head
      )}
      {children}
    </section>
  );
}
