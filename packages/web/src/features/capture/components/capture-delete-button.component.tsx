import { Button } from '@/shared/ui/button';
import { stopRowNavigation } from './capture-name-cell.component';

interface CaptureDeleteButtonProps {
  /** How the capture is named back to the operator in the confirmation. */
  label: string;
  isConfirming: boolean;
  isDeleting: boolean;
  /** Set when the last attempt failed. The row stays exactly where it was. */
  error: string | null;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Deleting a capture, behind a confirmation.
 *
 * Irreversible and cascading to tens of thousands of rows, so nothing is requested until the
 * operator confirms — and the confirmation names the capture, because two runs of the same hunt ten
 * minutes apart are the case this screen exists for.
 *
 * Built from `Button` rather than a modal: `shared/ui` has no dialog primitive, and an inline
 * confirmation in the row keeps the row the operator is looking at visible while they answer.
 *
 * Every control stops the click reaching the row, which would otherwise open the capture.
 */
export function CaptureDeleteButton({
  label,
  isConfirming,
  isDeleting,
  error,
  onAsk,
  onConfirm,
  onCancel,
}: CaptureDeleteButtonProps) {
  if (!isConfirming) {
    return (
      <span className="flex flex-col gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={(event) => {
            stopRowNavigation(event);
            onAsk();
          }}
        >
          Delete
        </Button>
        {error !== null && (
          <span role="alert" className="text-destructive text-xs">
            {error}
          </span>
        )}
      </span>
    );
  }

  return (
    <div role="alertdialog" aria-label={`Delete ${label}`} className="flex flex-col gap-1">
      <span className="text-xs">Delete “{label}” and everything recorded under it?</span>
      <span className="flex items-center gap-2">
        <Button
          variant="destructive"
          size="sm"
          disabled={isDeleting}
          onClick={(event) => {
            stopRowNavigation(event);
            onConfirm();
          }}
        >
          {isDeleting ? 'Deleting…' : 'Confirm'}
        </Button>
        <Button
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
    </div>
  );
}
