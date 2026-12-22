'use client';

import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '../Table/Table';
import { Icon } from '../Icon/Icon';
import { EmptyState } from '../EmptyState/EmptyState';

export type SortDirection = 'asc' | 'desc';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  /** Cell content. Defaults to String(row[key]) when omitted. */
  render?: (row: T) => ReactNode;
  /** Value compared when sorting by this column. Defaults to row[key].
   * Required if `key` isn't a property on T (a computed/joined column). */
  sortValue?: (row: T) => string | number;
  align?: 'start' | 'end';
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  /** Initial sort — uncontrolled after mount, like Table itself has no
   * externally-controlled state. */
  defaultSortKey?: string;
  defaultSortDirection?: SortDirection;
  emptyMessage?: string;
  className?: string;
}

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * DataTable — a table from `columns` and `data`, sorted by the heading that is pressed: up, down, then as it came. It holds the sorting
 * itself. It draws every row it is given: filtering, and pages of a long list, are the app's.
 */
export function DataTable<T>({
  columns,
  data,
  getRowKey,
  defaultSortKey,
  defaultSortDirection = 'asc',
  emptyMessage = 'No results.',
  className,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | undefined>(defaultSortKey);
  const [sortDirection, setSortDirection] = useState<SortDirection>(defaultSortDirection);

  const sortColumn = columns.find((c) => c.key === sortKey);

  const sortedData = useMemo(() => {
    if (!sortColumn) return data;
    const getValue =
      sortColumn.sortValue ??
      ((row: T) => (row as Record<string, unknown>)[sortColumn.key] as string | number);
    const sorted = [...data].sort((a, b) => compareValues(getValue(a), getValue(b)));
    return sortDirection === 'asc' ? sorted : sorted.reverse();
  }, [data, sortColumn, sortDirection]);

  function handleSort(column: DataTableColumn<T>) {
    if (!column.sortable) return;
    if (sortKey !== column.key) {
      setSortKey(column.key);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortKey(undefined);
      setSortDirection('asc');
    }
  }

  if (data.length === 0) {
    return <EmptyState heading={emptyMessage} />;
  }

  return (
    <Table className={className}>
      <TableHead>
        <TableRow>
          {columns.map((column) => {
            const isSorted = sortKey === column.key;
            const ariaSort = !column.sortable
              ? undefined
              : isSorted
                ? sortDirection === 'asc'
                  ? 'ascending'
                  : 'descending'
                : 'none';
            return (
              <TableHeaderCell
                key={column.key}
                aria-sort={ariaSort}
                style={column.align === 'end' ? { textAlign: 'end' } : undefined}
              >
                {column.sortable ? (
                  <button
                    type="button"
                    className={cn(
                      focusRing,
                      // On the line of the headings that are not buttons, whichever of the arrow and the word is first.
                      'ui:inline-flex ui:cursor-pointer ui:items-center ui:gap-1 ui:rounded-sm ui:border-0 ui:bg-transparent ui:p-0 ui:align-bottom',
                      'ui:[font:inherit] ui:text-inherit ui:hover:text-foreground',
                      // Over a column set to the end the arrow is before the heading, which so ends where the figures do.
                      column.align === 'end' && 'ui:flex-row-reverse',
                    )}
                    onClick={() => handleSort(column)}
                  >
                    {column.header}
                    <span className="ui:inline-flex ui:size-4 ui:shrink-0 ui:items-center ui:justify-center">
                      {isSorted && (
                        <Icon
                          name={sortDirection === 'asc' ? 'chevron-up' : 'chevron-down'}
                          size="sm"
                          aria-hidden
                        />
                      )}
                    </span>
                  </button>
                ) : (
                  column.header
                )}
              </TableHeaderCell>
            );
          })}
        </TableRow>
      </TableHead>
      <TableBody>
        {sortedData.map((row) => (
          <TableRow key={getRowKey(row)}>
            {columns.map((column) => (
              <TableCell
                key={column.key}
                style={column.align === 'end' ? { textAlign: 'end' } : undefined}
              >
                {column.render
                  ? column.render(row)
                  : String((row as Record<string, unknown>)[column.key] ?? '')}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
