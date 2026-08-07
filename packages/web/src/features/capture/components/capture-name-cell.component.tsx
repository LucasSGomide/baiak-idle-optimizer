import { useState } from 'react';

import { Button } from '@/shared/ui/button';

interface CaptureNameCellProps {
  /** What the row shows when it is not being edited — the stored name, or the hunt name. */
  displayed: string;
  /** The stored name the editor opens on. Empty for a run that was never labelled. */
  storedName: string;
  isEditing: boolean;
  isSaving: boolean;
  /** Set when the last attempt failed. The editor stays open, so the attempt is not lost. */
  error: string | null;
  onEdit: () => void;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

/**
 * A run's name, renamed in place.
 *
 * The page owns which row is being edited and whether the save succeeded; the **draft** is the
 * cell's own, because it is transient text with no meaning outside the open editor. Keeping it here
 * also keeps the page's column list stable — a draft on the page rebuilt the table's columns on
 * every keystroke, which remounted this input and dropped every character after the first.
 *
 * The cell renders the **stored** name until the list re-reads, so a failed rename leaves nothing
 * new on screen and the table can never end up disagreeing with the database.
 */
export function CaptureNameCell({
  displayed,
  storedName,
  isEditing,
  isSaving,
  error,
  onEdit,
  onSubmit,
  onCancel,
}: CaptureNameCellProps) {
  if (!isEditing) {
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
    // Keyed on the stored name so the editor remounts — and reseeds its draft — when the list
    // re-reads under it, rather than holding text that no longer relates to the row.
    <CaptureNameEditor
      key={storedName}
      displayed={displayed}
      storedName={storedName}
      isSaving={isSaving}
      error={error}
      onSubmit={onSubmit}
      onCancel={onCancel}
    />
  );
}

function CaptureNameEditor({
  displayed,
  storedName,
  isSaving,
  error,
  onSubmit,
  onCancel,
}: Pick<
  CaptureNameCellProps,
  'displayed' | 'storedName' | 'isSaving' | 'error' | 'onSubmit' | 'onCancel'
>) {
  const [draft, setDraft] = useState(storedName);

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(draft);
      }}
    >
      <span className="flex items-center gap-2">
        <input
          className="border-input bg-background w-40 rounded-md border px-2 py-1 text-sm"
          aria-label={`Name for ${displayed}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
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
