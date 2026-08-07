import { Badge } from '@/shared/ui/badge';
import type { Capture } from '../types/capture.type';
import { formatPartyLevelRange, heterogeneityReasonLabel } from '../utils/capture-format.util';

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
 * The warning carries its reason and nothing else. *When* the state changed is on the report
 * screen, which is where a flagged capture gets windowed around the change; in the table it cost a
 * column's width to say something no one acts on from a list. A flagged capture is still usable, so
 * this is a caution, not an error.
 */
function HeterogeneityWarning({ capture }: { capture: Capture }) {
  return (
    // `output` carries the `status` role implicitly — the same announcement, without the attribute
    // oxlint's jsx-a11y rule rejects.
    <output>
      <Badge variant="destructive">
        {capture.reason === null
          ? 'state changed mid-capture'
          : heterogeneityReasonLabel(capture.reason)}
      </Badge>
    </output>
  );
}
