import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  getCaptureControllerListQueryKey,
  useCaptureControllerList,
  useCaptureControllerRemove,
  useCaptureControllerRename,
} from '@/api/generated/captures/captures';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataTable } from '@/shared/ui/data-table.component';
import { CaptureDeleteButton } from '../components/capture-delete-button.component';
import { CapturePartyLevelsCell, CaptureStateCell } from '../components/capture-cells.component';
import { CaptureFilters } from '../components/capture-filters.component';
import { CaptureNameCell, stopRowNavigation } from '../components/capture-name-cell.component';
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
 * component body is a component defined during render, which oxlint rejects and which remounts the
 * cell on every keystroke. `deltaColumns` in `capture-diff.page.tsx` is the same shape.
 */
function captureColumns(state: CaptureColumnState): ColumnDef<Capture, unknown>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <CaptureNameCell
          captureId={row.original.id}
          displayed={formatCaptureName(row.original)}
          storedName={row.original.name ?? ''}
          isEditing={state.editingId === row.original.id}
          isSaving={state.rename.isPending && state.editingId === row.original.id}
          error={state.editingId === row.original.id ? state.renameError : null}
          onSubmit={(name) => {
            state.rename.mutate({ id: row.original.id, data: { name } });
          }}
          onCancel={() => {
            state.setEditingId(null);
            state.setRenameError(null);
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
      // Rename moved here from the name cell, which is now the row's link. Both stop propagation:
      // they sit inside a row that opens the capture on click.
      cell: ({ row }) => (
        <span className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              stopRowNavigation(event);
              state.setEditingId(row.original.id);
              state.setRenameError(null);
            }}
          >
            <Pencil aria-hidden="true" className="size-4" />
            Rename
          </Button>
          <CaptureDeleteButton
            label={formatCaptureName(row.original)}
            isConfirming={state.confirmingId === row.original.id}
            isDeleting={state.remove.isPending && state.confirmingId === row.original.id}
            error={state.confirmingId === row.original.id ? state.deleteError : null}
            onAsk={() => {
              state.setConfirmingId(row.original.id);
              state.setDeleteError(null);
            }}
            onConfirm={() => {
              state.remove.mutate({ id: row.original.id });
            }}
            onCancel={() => {
              state.setConfirmingId(null);
              state.setDeleteError(null);
            }}
          />
        </span>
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

  const columns = useMemo(
    () =>
      captureColumns({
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
      }),
    [confirmingId, deleteError, editingId, remove, rename, renameError],
  );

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
