import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import {
  getCaptureControllerListQueryKey,
  useCaptureControllerList,
  useCaptureControllerRemove,
  useCaptureControllerRename,
} from '@/api/generated/captures/captures';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { CaptureDeleteButton } from '../components/capture-delete-button.component';
import { CaptureNameCell } from '../components/capture-name-cell.component';
import { CaptureRow } from '../components/capture-row.component';
import { formatCaptureName, formatHuntName } from '../utils/capture-format.util';

/** What a failed mutation says when the client gives nothing more specific. */
function failureMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback;
}

/**
 * The only read surface roadmap 04 owns: which captures exist, what they cover, and which ones are
 * unsafe to compare. The query lives here, not in the row, so a later detail screen can reuse the
 * row with a capture it already holds.
 *
 * Roadmap 34 adds the two writes a spoiled or unlabelled run needs. They live here for the same
 * reason the query does — a component may not reach the generated client — and both invalidate the
 * list rather than patching a row, so what is on screen is always what the database answered.
 */
export function CapturesPage() {
  const { data: captures, isPending, isError, error } = useCaptureControllerList();
  const queryClient = useQueryClient();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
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
              <CardDescription>{captures.length} in total</CardDescription>
            </CardHeader>
            <CardContent>
              {/* `Table` brings its own scroll container, so a wide row scrolls here and never
                  pushes the page body sideways. */}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Hunt</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Party levels</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {captures.map((capture) => (
                    <CaptureRow
                      key={capture.id}
                      capture={capture}
                      nameCell={
                        <CaptureNameCell
                          displayed={formatCaptureName(capture)}
                          draft={editingId === capture.id ? draft : null}
                          isSaving={rename.isPending && editingId === capture.id}
                          error={editingId === capture.id ? renameError : null}
                          onEdit={() => {
                            setEditingId(capture.id);
                            setDraft(capture.name ?? '');
                            setRenameError(null);
                          }}
                          onDraftChange={setDraft}
                          onSubmit={() => {
                            rename.mutate({ id: capture.id, data: { name: draft } });
                          }}
                          onCancel={() => {
                            setEditingId(null);
                            setRenameError(null);
                          }}
                        />
                      }
                      actions={
                        <CaptureDeleteButton
                          label={formatCaptureName(capture)}
                          isConfirming={confirmingId === capture.id}
                          isDeleting={remove.isPending && confirmingId === capture.id}
                          error={confirmingId === capture.id ? deleteError : null}
                          onAsk={() => {
                            setConfirmingId(capture.id);
                            setDeleteError(null);
                          }}
                          onConfirm={() => {
                            remove.mutate({ id: capture.id });
                          }}
                          onCancel={() => {
                            setConfirmingId(null);
                            setDeleteError(null);
                          }}
                        />
                      }
                    >
                      {/*
                        The link lives here rather than inside the row: a row renders from props and
                        stays router-free, so a component test can pass it a capture without
                        mounting a route tree (architecture-web.md, Data access).
                      */}
                      <Link
                        to="/captures/$captureId"
                        params={{ captureId: String(capture.id) }}
                        className="underline-offset-4 hover:underline"
                      >
                        {formatHuntName(capture)}
                      </Link>
                    </CaptureRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
