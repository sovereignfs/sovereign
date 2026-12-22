import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import styles from './Table.module.css';

export interface TableProps {
  children: ReactNode;
  className?: string;
}

/**
 * Table — thin, styled wrappers around the native table elements. From
 * shadcn/ui's `table`; the fade at the side is ours.
 *
 * Not a data grid: no sort, filter, or virtualization. `Table` wraps its
 * content in a horizontally-scrolling container (masked-edge fade, hidden
 * scrollbar — same technique as `NavTabs`) so a table wider than its
 * container scrolls instead of overflowing the page, at any viewport size.
 */
export function Table({ children, className }: TableProps) {
  return (
    <div className={styles.scrollContainer}>
      <table data-slot="table" className={cn('ui:w-full ui:border-collapse ui:text-sm', className)}>
        {children}
      </table>
    </div>
  );
}

export function TableHead({ children }: { children: ReactNode }) {
  return <thead className="ui:[&>tr]:border-input">{children}</thead>;
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody className="ui:[&>tr:last-child]:border-b-0">{children}</tbody>;
}

export function TableRow({ children }: { children: ReactNode }) {
  return <tr className="ui:border-b ui:border-border">{children}</tr>;
}

export function TableHeaderCell({ children, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className="ui:px-3 ui:py-2 ui:text-left ui:font-semibold ui:whitespace-nowrap ui:text-muted-foreground"
      {...rest}
    >
      {children}
    </th>
  );
}

export function TableCell({ children, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className="ui:px-3 ui:py-2 ui:text-foreground" {...rest}>
      {children}
    </td>
  );
}
