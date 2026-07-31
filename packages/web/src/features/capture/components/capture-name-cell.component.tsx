import { Button } from '@/shared/ui/button';

interface CaptureNameCellProps {
  /** What the row shows when it is not being edited — the stored name, or the hunt name. */
  displayed: string;
  /** Null when the cell is idle; the draft text when the editor is open. */
  draft: string | null;
  isSaving: boolean;
  /** Set when the last attempt failed. The editor stays open, so the attempt is not lost. */
  error: string | null;
  onEdit: () => void;
  onDraftChange: (next: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

/**
 * A run's name, renamed in place.
 *
 * Fully controlled: the page owns which row is being edited and what the draft says, because the
 * page is what knows whether a save succeeded. The cell renders the **stored** name until the list
 * re-reads — a failed rename therefore leaves nothing new on screen, so the table can never end up
 * disagreeing with the database.
 */
export function CaptureNameCell({
  displayed,
  draft,
  isSaving,
  error,
  onEdit,
  onDraftChange,
  onSubmit,
  onCancel,
}: CaptureNameCellProps) {
  if (draft === null) {
    return (
      <span className="flex items-center gap-2">
        <span>{displayed}</span>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          Rename
        </Button>
      </span>
    );
  }

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <span className="flex items-center gap-2">
        <input
          className="border-input bg-background w-40 rounded-md border px-2 py-1 text-sm"
          aria-label={`Name for ${displayed}`}
          value={draft}
          onChange={(event) => {
            onDraftChange(event.target.value);
          }}
        />
        <Button type="submit" size="sm" disabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </span>
      {error !== null && (
        <span role="alert" className="text-destructive text-xs">
          {error}
        </span>
      )}
    </form>
  );
}
