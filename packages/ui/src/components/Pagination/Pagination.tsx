'use client';

import { Icon } from '../Icon/Icon';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';

export interface PaginationProps {
  /** 1-indexed current page. */
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  className?: string;
  'aria-label'?: string;
}

type PageEntry = number | 'ellipsis';

/** First page, last page, current page ± 1 sibling, ellipsis for gaps. */
function getPageList(page: number, totalPages: number): PageEntry[] {
  if (totalPages <= 1) return [1];

  const siblingCount = 1;
  const startPage = Math.max(2, page - siblingCount);
  const endPage = Math.min(totalPages - 1, page + siblingCount);

  const pages: PageEntry[] = [1];
  if (startPage > 2) pages.push('ellipsis');
  for (let p = startPage; p <= endPage; p++) {
    pages.push(p);
  }
  if (endPage < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

const place =
  'ui:inline-flex ui:items-center ui:justify-center ui:min-w-control-sm ui:h-control-sm ui:font-sans ui:text-sm';

const pageButton = (current = false): string =>
  cn(
    place,
    'ui:rounded-md ui:tabular-nums ui:cursor-pointer ui:disabled:opacity-50 ui:disabled:cursor-not-allowed',
    current
      ? 'ui:bg-primary ui:text-primary-foreground'
      : 'ui:text-foreground ui:hover:not-disabled:bg-muted',
    focusRing,
  );

/** Pagination — first, last and the pages around this one. From shadcn/ui's `pagination`. */
export function Pagination({
  page,
  totalPages,
  onChange,
  className,
  'aria-label': ariaLabel = 'Pagination',
}: PaginationProps) {
  const pages = getPageList(page, totalPages);

  return (
    <nav
      aria-label={ariaLabel}
      data-slot="pagination"
      className={cn('ui:flex ui:items-center ui:gap-1', className)}
    >
      <button
        type="button"
        className={pageButton()}
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        <Icon name="chevron-left" size="sm" aria-hidden />
      </button>
      <ul className="ui:flex ui:items-center ui:gap-1 ui:m-0 ui:p-0 ui:list-none">
        {pages.map((p, index) =>
          p === 'ellipsis' ? (
            <li
              key={`ellipsis-${index}`}
              className={cn(place, 'ui:text-muted-foreground')}
              aria-hidden="true"
            >
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                className={cn(pageButton(p === page), 'ui:px-2')}
                onClick={() => onChange(p)}
                aria-current={p === page ? 'page' : undefined}
                aria-label={`Page ${p}`}
              >
                {p}
              </button>
            </li>
          ),
        )}
      </ul>
      <button
        type="button"
        className={pageButton()}
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        aria-label="Next page"
      >
        <Icon name="chevron-right" size="sm" aria-hidden />
      </button>
    </nav>
  );
}
