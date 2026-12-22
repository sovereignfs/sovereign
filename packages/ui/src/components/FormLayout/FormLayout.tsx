import type { FormHTMLAttributes, ReactNode } from 'react';
import { Row } from '../Row/Row';
import styles from './FormLayout.module.css';

export interface FormLayoutProps extends FormHTMLAttributes<HTMLFormElement> {
  /** The buttons, the main one first. Left out, or `null`, there is no row for them. */
  actions?: ReactNode;
  /** What came of sending it, usually an `Alert`, under the buttons. */
  message?: ReactNode;
  /** The fields, one under the other. Put a `Grid` around those that belong side by side. */
  children?: ReactNode;
}

/**
 * FormLayout: a `<form>` with its fields, then its buttons, then what came of it, in the same places on every page. It takes
 * everything a `<form>` does and adds no behaviour: how it is sent, and what is checked, stays the page's.
 */
export function FormLayout({ actions, message, className, children, ...rest }: FormLayoutProps) {
  return (
    <form className={[styles.form, className].filter(Boolean).join(' ')} {...rest}>
      {children}
      {actions ? <Row>{actions}</Row> : null}
      {message}
    </form>
  );
}
