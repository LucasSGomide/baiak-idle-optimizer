import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';

import { Pager } from '@/shared/ui/pager.component';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

/** What the table forwards to the shared `Pager`, which owns the control itself. */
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
        <Pager
          pageIndex={pageIndex}
          pageCount={pageCount}
          pageSize={pagination.pageSize}
          pageSizeOptions={pagination.pageSizeOptions}
          total={data.length}
          onPageIndexChange={pagination.onPageIndexChange}
          onPageSizeChange={pagination.onPageSizeChange}
        />
      )}
    </div>
  );
}
