import { useId } from 'react';

import { Button } from '@/shared/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

/**
 * Paging is **controlled**: the pager renders the page it is told to and reports what the user
 * asked for. The owner holds the state, which is what lets a screen keep it in the URL rather than
 * in a hook the back button cannot see.
 */
export type PagerProps = {
  pageIndex: number;
  pageCount: number;
  pageSize: number;
  pageSizeOptions: number[];
  /** How many items there are in total, before the page was cut out of them. */
  total: number;
  /** What the page holds. `DataTable` pages rows; the boss grid pages cards. */
  itemLabel?: string;
  onPageIndexChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

/**
 * One pager, shared by everything that pages. Extracted from `data-table.component.tsx` when the
 * boss grid needed the same control without being a table — a second pager would have been a second
 * set of labels and a second idea of what "Next" does at the last page.
 */
export function Pager({
  pageIndex,
  pageCount,
  pageSize,
  pageSizeOptions,
  total,
  itemLabel = 'Rows',
  onPageIndexChange,
  onPageSizeChange,
}: PagerProps) {
  // Generated rather than fixed: two pagers on one screen would otherwise share an id, and a label
  // that points at the wrong control is worse than no label.
  const sizeId = useId();

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <label htmlFor={sizeId} className="text-muted-foreground text-sm">
          {itemLabel} per page
        </label>
        <Select
          value={String(pageSize)}
          onValueChange={(value) => {
            onPageSizeChange(Number(value));
          }}
        >
          <SelectTrigger id={sizeId} className="h-8 w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-muted-foreground text-sm">
          Page {pageIndex + 1} of {pageCount} · {total} in total
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={pageIndex === 0}
          onClick={() => {
            onPageIndexChange(pageIndex - 1);
          }}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pageIndex >= pageCount - 1}
          onClick={() => {
            onPageIndexChange(pageIndex + 1);
          }}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
