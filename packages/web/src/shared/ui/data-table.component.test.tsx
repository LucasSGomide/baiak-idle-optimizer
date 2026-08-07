import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';

import { DataTable, type DataTablePagination } from './data-table.component';

type Row = { id: number; label: string };

const columns: ColumnDef<Row, unknown>[] = [
  { id: 'label', header: 'Label', cell: ({ row }) => row.original.label },
];

function rows(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    label: `row ${String(index + 1)}`,
  }));
}

function pagination(overrides: Partial<DataTablePagination> = {}): DataTablePagination {
  return {
    pageIndex: 0,
    pageSize: 10,
    pageSizeOptions: [10, 25, 50],
    onPageIndexChange: vi.fn(),
    onPageSizeChange: vi.fn(),
    ...overrides,
  };
}

/** One header row plus one row per rendered record. */
function bodyRowCount(): number {
  return within(screen.getByRole('table')).getAllByRole('row').length - 1;
}

describe('DataTable', () => {
  it('renders only the rows of the current page', () => {
    render(
      <DataTable columns={columns} data={rows(25)} pagination={pagination({ pageIndex: 1 })} />,
    );

    expect(bodyRowCount()).toBe(10);
    expect(screen.getByText('row 11')).toBeInTheDocument();
    expect(screen.queryByText('row 10')).not.toBeInTheDocument();
  });

  it('renders every row and no pager when it is not asked to page', () => {
    render(<DataTable columns={columns} data={rows(25)} />);

    expect(bodyRowCount()).toBe(25);
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('offers 10, 25 and 50 rows per page when the owner does', async () => {
    render(<DataTable columns={columns} data={rows(60)} pagination={pagination()} />);

    await userEvent.click(screen.getByRole('combobox'));

    for (const option of ['10', '25', '50']) {
      expect(screen.getByRole('option', { name: option })).toBeInTheDocument();
    }
  });

  it('reports the page the user asked for rather than paging itself', async () => {
    const onPageIndexChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={rows(25)}
        pagination={pagination({ onPageIndexChange })}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(onPageIndexChange).toHaveBeenCalledWith(1);
    // Controlled: nothing moved until the owner passes a new index back down.
    expect(screen.getByText('row 1')).toBeInTheDocument();
  });

  it('reports a page size change so the owner can reset to the first page', async () => {
    const onPageSizeChange = vi.fn();
    render(
      <DataTable columns={columns} data={rows(60)} pagination={pagination({ onPageSizeChange })} />,
    );

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getByRole('option', { name: '25' }));

    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });

  it('clamps a page index past the end to the last page instead of rendering an empty body', () => {
    render(
      <DataTable columns={columns} data={rows(12)} pagination={pagination({ pageIndex: 9 })} />,
    );

    expect(bodyRowCount()).toBe(2);
    expect(screen.getByText('row 11')).toBeInTheDocument();
  });

  it('calls onRowClick with the clicked row, and renders without the prop', async () => {
    const onRowClick = vi.fn();
    const { unmount } = render(
      <DataTable columns={columns} data={rows(3)} onRowClick={onRowClick} />,
    );

    await userEvent.click(screen.getByText('row 2'));

    expect(onRowClick).toHaveBeenCalledWith({ id: 2, label: 'row 2' });

    unmount();
    render(<DataTable columns={columns} data={rows(3)} />);
    expect(bodyRowCount()).toBe(3);
  });

  it('names each row when the owner says how, so a reader hears the row not its first cell', () => {
    render(
      <DataTable columns={columns} data={rows(2)} rowAriaLabel={(row) => `${row.label} record`} />,
    );

    expect(screen.getByRole('row', { name: 'row 1 record' })).toBeInTheDocument();
  });

  it('falls back to its empty message when there is nothing to show', () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="Nothing loaded." />);

    expect(screen.getByText('Nothing loaded.')).toBeInTheDocument();
  });
});
