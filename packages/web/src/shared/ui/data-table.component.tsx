import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';

import { Button } from '@/shared/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

/**
 * Paging is **controlled**: the table renders the page it is told to and reports what the user
 * asked for. The owner holds the state, which is what lets a screen keep it in the URL rather than
 * in a hook the back button cannot see.
 */
export type DataTablePagination = {
  pageIndex: number;
  pageSize: number;
  pageSizeOptions: number[];
  onPageIndexChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

type DataTableProps<TData> = {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  /** Rendered in place of the body when `data` is empty. */
  emptyMessage?: string;
  /** Omitted renders every row and no pager — the shape every screen had before one asked. */
  pagination?: DataTablePagination;
  /**
   * A whole-row click. A row that navigates still needs a real link inside it for the keyboard and
   * for opening in a new tab; this is the mouse convenience on top, never the only way through.
   */
  onRowClick?: (row: TData) => void;
  /** The row's accessible name, so a screen reader announces the row rather than its first cell. */
  rowAriaLabel?: (row: TData) => string;
};

/**
 * The one Tanstack Table wiring in the app. Screens whose column set is fixed and repeated per
 * segment declare columns and hand over the rows; screens with a one-off layout use the `Table`
 * primitives directly. Rendering and optional paging — no sorting or filtering until a screen asks.
 */
export function DataTable<TData>({
  columns,
  data,
  emptyMessage,
  pagination,
  onRowClick,
  rowAriaLabel,
}: DataTableProps<TData>) {
  const pageCount =
    pagination === undefined ? 1 : Math.max(1, Math.ceil(data.length / pagination.pageSize));

  // A page index past the end survives a filter narrowing the list or a page size growing, and the
  // URL can carry one straight from a bookmark. Clamping renders the last page instead of an empty
  // body — the state is not corrected, only what is shown.
  const pageIndex =
    pagination === undefined ? 0 : Math.min(Math.max(pagination.pageIndex, 0), pageCount - 1);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    ...(pagination === undefined
      ? {}
      : {
          getPaginationRowModel: getPaginationRowModel(),
          state: { pagination: { pageIndex, pageSize: pagination.pageSize } },
          manualPagination: false,
          onPaginationChange: () => {
            // Controlled by the owner through the callbacks below; Tanstack never drives it.
          },
        }),
  });

  const rows = table.getRowModel().rows;

  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="text-muted-foreground py-4 text-center"
              >
                {emptyMessage ?? 'Nothing to show.'}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow
                key={row.id}
                {...(rowAriaLabel === undefined
                  ? {}
                  : { 'aria-label': rowAriaLabel(row.original) })}
                {...(onRowClick === undefined
                  ? {}
                  : {
                      className: 'hover:bg-muted/50 cursor-pointer',
                      onClick: () => {
                        onRowClick(row.original);
                      },
                    })}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {pagination !== undefined && (
        <DataTablePager
          pagination={pagination}
          pageIndex={pageIndex}
          pageCount={pageCount}
          total={data.length}
        />
      )}
    </div>
  );
}

function DataTablePager({
  pagination,
  pageIndex,
  pageCount,
  total,
}: {
  pagination: DataTablePagination;
  pageIndex: number;
  pageCount: number;
  total: number;
}) {
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <label htmlFor="data-table-page-size" className="text-muted-foreground text-sm">
          Rows per page
        </label>
        <Select
          value={String(pagination.pageSize)}
          onValueChange={(value) => {
            pagination.onPageSizeChange(Number(value));
          }}
        >
          <SelectTrigger id="data-table-page-size" className="h-8 w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pagination.pageSizeOptions.map((option) => (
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
            pagination.onPageIndexChange(pageIndex - 1);
          }}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pageIndex >= pageCount - 1}
          onClick={() => {
            pagination.onPageIndexChange(pageIndex + 1);
          }}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
