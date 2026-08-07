import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { Button } from '@/shared/ui/button';

/** Keeps a click inside a control from reaching the row, which would open the capture. */
export function stopRowNavigation(event: { stopPropagation: () => void }): void {
  event.stopPropagation();
}

interface CaptureNameCellProps {
  /** The capture the name opens. The cell holds the row's one real link. */
  captureId: number;
  /** What the row shows when it is not being edited — the stored name, or the hunt name. */
  displayed: string;
  /** The stored name the editor opens on. Empty for a run that was never labelled. */
  storedName: string;
  isEditing: boolean;
  isSaving: boolean;
  /** Set when the last attempt failed. The editor stays open, so the attempt is not lost. */
  error: string | null;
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
  captureId,
  displayed,
  storedName,
  isEditing,
  isSaving,
  error,
  onSubmit,
  onCancel,
}: CaptureNameCellProps) {
  if (!isEditing) {
    return (
      // The row opens the capture on click, but the keyboard and "open in a new tab" need a real
      // link — so the name *is* one, styled as plain text rather than as a second destination.
      <Link
        to="/captures/$captureId"
        params={{ captureId: String(captureId) }}
        className="block text-inherit no-underline"
      >
        {displayed}
      </Link>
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
          // Picking Rename from the menu is the only way in, and the menu item is gone by the time
          // this mounts — so the editor takes focus itself rather than inheriting it.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          value={draft}
          // Escape abandons the edit. The row is in a table, not a dialog, so nothing else is
          // listening for it — without this the key would do nothing at all.
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              onCancel();
            }
          }}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          // The editor sits inside a row that opens the capture on click. Each control stops the
          // click here, so editing a name never navigates away mid-edit.
          onClick={stopRowNavigation}
        />
        <Button type="submit" size="sm" disabled={isSaving} onClick={stopRowNavigation}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(event) => {
            stopRowNavigation(event);
            onCancel();
          }}
        >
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
