import { Badge } from '@/shared/ui/badge';
import type { Capture } from '../types/capture.type';
import {
  formatCaptureInstant,
  formatPartyLevelRange,
  heterogeneityReasonLabel,
} from '../utils/capture-format.util';

/**
 * The cells of the captures table that are more than a formatted string. They live apart from the
 * page so a component test renders them without a route tree or a query client; the page owns the
 * column list and anything that drives a mutation.
 */

/** The party's level span, or a note that nobody was snapshotted before the run started. */
export function CapturePartyLevelsCell({ capture }: { capture: Capture }) {
  const partyLevels = formatPartyLevelRange(capture.partyLevelRange);

  return partyLevels === null ? (
    <span className="text-muted-foreground">not snapshotted</span>
  ) : (
    <Badge variant="outline">{partyLevels}</Badge>
  );
}

/** Whether the capture's numbers can be trusted against another capture's. */
export function CaptureStateCell({ capture }: { capture: Capture }) {
  return capture.isHeterogeneous ? (
    <HeterogeneityWarning capture={capture} />
  ) : (
    <Badge variant="secondary">consistent</Badge>
  );
}

/**
 * The warning carries its reason and the instant the state changed, so the user knows *why* the
 * numbers may not compare rather than just that they might not. A flagged capture is still usable —
 * it can be windowed around the change — so this is a caution, not an error.
 */
function HeterogeneityWarning({ capture }: { capture: Capture }) {
  const changedAt =
    capture.heterogeneousAt === null ? null : formatCaptureInstant(capture.heterogeneousAt);

  return (
    // `output` carries the `status` role implicitly — the same announcement, without the attribute
    // oxlint's jsx-a11y rule rejects.
    <output className="flex items-center gap-2">
      <Badge variant="destructive">
        {capture.reason === null
          ? 'state changed mid-capture'
          : heterogeneityReasonLabel(capture.reason)}
      </Badge>
      {changedAt !== null && <span className="text-muted-foreground">at {changedAt}</span>}
    </output>
  );
}
