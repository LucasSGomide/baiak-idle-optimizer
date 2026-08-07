import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useRef, useState } from 'react';

import {
  getCaptureControllerListQueryKey,
  useCaptureControllerList,
  useCaptureControllerRemove,
  useCaptureControllerRename,
} from '@/api/generated/captures/captures';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataTable } from '@/shared/ui/data-table.component';
import { CaptureRowActions } from '../components/capture-row-actions.component';
import { CapturePartyLevelsCell, CaptureStateCell } from '../components/capture-cells.component';
import { CaptureFilters } from '../components/capture-filters.component';
import { CaptureNameCell } from '../components/capture-name-cell.component';
import type { Capture } from '../types/capture.type';
import { selectCaptures } from '../utils/capture-filter.util';
import {
  formatCaptureDuration,
  formatCaptureName,
  formatHuntName,
  formatUserscriptVersion,
} from '../utils/capture-format.util';
import {
  CAPTURE_PAGE_SIZES,
  capturesSearchQuery,
  capturesSearchState,
  withCapturePage,
  withCapturePageSize,
  withCaptureQuery,
} from '../utils/captures-search.util';

/** What a failed mutation says when the client gives nothing more specific. */
function failureMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback;
}

/** Everything the columns need from the page: which row is open, and what to do about it. */
type CaptureColumnState = {
  editingId: number | null;
  renameError: string | null;
  confirmingId: number | null;
  deleteError: string | null;
  rename: {
    isPending: boolean;
    mutate: (variables: { id: number; data: { name: string } }) => void;
  };
  remove: { isPending: boolean; mutate: (variables: { id: number }) => void };
  setEditingId: (id: number | null) => void;
  setRenameError: (message: string | null) => void;
  setConfirmingId: (id: number | null) => void;
  setDeleteError: (message: string | null) => void;
};

/**
 * The captures table's columns.
 *
 * Module-level and parameterised rather than declared inside the page: a `cell` written in the
 * component body is a component defined during render, which oxlint rejects. `deltaColumns` in
 * `capture-diff.page.tsx` is the same shape.
 *
 * It takes a **ref**, not the state itself, so the column list is built once and never changes
 * identity. Rebuilding it makes Tanstack rebuild its column model, which remounts every cell —
 * that dropped the rename draft on each keystroke and reset the action menu's focus tracking. The
 * cells still see fresh values, because the page re-rendering re-invokes them.
 */
function captureColumns(stateRef: { current: CaptureColumnState }): ColumnDef<Capture, unknown>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <CaptureNameCell
          captureId={row.original.id}
          displayed={formatCaptureName(row.original)}
          storedName={row.original.name ?? ''}
          isEditing={stateRef.current.editingId === row.original.id}
          isSaving={
            stateRef.current.rename.isPending && stateRef.current.editingId === row.original.id
          }
          error={
            stateRef.current.editingId === row.original.id ? stateRef.current.renameError : null
          }
          onSubmit={(name) => {
            stateRef.current.rename.mutate({ id: row.original.id, data: { name } });
          }}
          onCancel={() => {
            stateRef.current.setEditingId(null);
            stateRef.current.setRenameError(null);
          }}
        />
      ),
    },
    {
      id: 'hunt',
      header: 'Hunt',
      // Plain text now that the row itself opens the capture — two links in a row that is also
      // clickable read as two different destinations.
      cell: ({ row }) => <span className="font-medium">{formatHuntName(row.original)}</span>,
    },
    {
      id: 'duration',
      header: 'Duration',
      cell: ({ row }) => formatCaptureDuration(row.original),
    },
    {
      id: 'partyLevels',
      header: 'Party levels',
      cell: ({ row }) => <CapturePartyLevelsCell capture={row.original} />,
    },
    {
      id: 'state',
      header: 'State',
      cell: ({ row }) => <CaptureStateCell capture={row.original} />,
    },
    {
      id: 'version',
      header: 'Version',
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {formatUserscriptVersion(row.original)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <CaptureRowActions
          label={formatCaptureName(row.original)}
          isConfirming={stateRef.current.confirmingId === row.original.id}
          isDeleting={
            stateRef.current.remove.isPending && stateRef.current.confirmingId === row.original.id
          }
          error={
            stateRef.current.confirmingId === row.original.id ? stateRef.current.deleteError : null
          }
          onRename={() => {
            stateRef.current.setEditingId(row.original.id);
            stateRef.current.setRenameError(null);
          }}
          onAsk={() => {
            stateRef.current.setConfirmingId(row.original.id);
            stateRef.current.setDeleteError(null);
          }}
          onConfirm={() => {
            stateRef.current.remove.mutate({ id: row.original.id });
          }}
          onCancel={() => {
            stateRef.current.setConfirmingId(null);
            stateRef.current.setDeleteError(null);
          }}
        />
      ),
    },
  ];
}

/**
 * The only read surface roadmap 04 owns: which captures exist, what they cover, and which ones are
 * unsafe to compare. The query lives here, not in the cells, so a later detail screen can reuse
 * them with a capture it already holds.
 *
 * Roadmap 34 adds the two writes a spoiled or unlabelled run needs. They live here for the same
 * reason the query does — a component may not reach the generated client — and both invalidate the
 * list rather than patching a row, so what is on screen is always what the database answered.
 *
 * Roadmap 53 pages the table, because it only ever grows. Paging is in the URL, so coming back
 * from a report lands where the user left rather than at the top.
 */
export function CapturesPage() {
  const { data: captures, isPending, isError, error } = useCaptureControllerList();
  const queryClient = useQueryClient();
  const search = useSearch({ from: '/captures' });
  const { pageIndex, pageSize } = capturesSearchState(search);
  const query = capturesSearchQuery(search);
  const navigate = useNavigate();

  // Selection over what is already loaded — the query never reaches the API. Memoised on the URL's
  // own values rather than on `query`, which is a fresh object every render.
  const matched = useMemo(
    () => (captures === undefined ? [] : selectCaptures(captures, capturesSearchQuery(search))),
    [captures, search],
  );

  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const invalidateList = async () => {
    await queryClient.invalidateQueries({ queryKey: getCaptureControllerListQueryKey() });
  };

  const rename = useCaptureControllerRename({
    mutation: {
      onSuccess: async () => {
        setEditingId(null);
        setRenameError(null);
        await invalidateList();
      },
      // The editor stays open on failure, and the cell still shows the stored name — the screen
      // never claims a rename the database refused.
      onError: (failure) => {
        setRenameError(failureMessage(failure, 'Could not rename this capture'));
      },
    },
  });

  const remove = useCaptureControllerRemove({
    mutation: {
      onSuccess: async () => {
        setConfirmingId(null);
        setDeleteError(null);
        await invalidateList();
      },
      onError: (failure) => {
        setDeleteError(failureMessage(failure, 'Could not delete this capture'));
      },
    },
  });

  // Refreshed every render and read by the cells; see `captureColumns`.
  const stateRef = useRef<CaptureColumnState>({
    editingId,
    renameError,
    confirmingId,
    deleteError,
    rename,
    remove,
    setEditingId,
    setRenameError,
    setConfirmingId,
    setDeleteError,
  });
  stateRef.current = {
    editingId,
    renameError,
    confirmingId,
    deleteError,
    rename,
    remove,
    setEditingId,
    setRenameError,
    setConfirmingId,
    setDeleteError,
  };

  const columns = useMemo(() => captureColumns(stateRef), []);

  return (
    <section>
      <h1 className="text-xl font-semibold">Captures</h1>
      <p className="text-muted-foreground mt-1">
        Every loaded capture, newest first. A flagged capture had its party state move mid-run.
      </p>

      <div className="mt-6 space-y-4">
        {isPending && <p className="text-muted-foreground">Loading captures…</p>}

        {isError && (
          <p role="alert" className="text-destructive">
            Could not load captures: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {captures?.length === 0 && (
          <p className="text-muted-foreground">No captures have been loaded yet.</p>
        )}

        {captures !== undefined && captures.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Loaded captures</CardTitle>
              <CardDescription>
                {matched.length === captures.length
                  ? `${String(captures.length)} in total`
                  : `${String(matched.length)} of ${String(captures.length)}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <CaptureFilters
                query={query}
                onChange={(next) => {
                  void navigate({ to: '/captures', search: withCaptureQuery(search, next) });
                }}
              />
              {/* `Table` brings its own scroll container, so a wide row scrolls here and never
                  pushes the page body sideways. */}
              <DataTable
                columns={columns}
                data={matched}
                emptyMessage="No capture matches this filter."
                onRowClick={(capture) => {
                  void navigate({
                    to: '/captures/$captureId',
                    params: { captureId: String(capture.id) },
                  });
                }}
                rowAriaLabel={(capture) => `${formatHuntName(capture)} capture`}
                pagination={{
                  pageIndex,
                  pageSize,
                  pageSizeOptions: [...CAPTURE_PAGE_SIZES],
                  onPageIndexChange: (nextIndex) => {
                    void navigate({
                      to: '/captures',
                      search: withCapturePage(search, nextIndex + 1),
                    });
                  },
                  onPageSizeChange: (nextSize) => {
                    void navigate({
                      to: '/captures',
                      search: withCapturePageSize(search, nextSize),
                    });
                  },
                }}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
