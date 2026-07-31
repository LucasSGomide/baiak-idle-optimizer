import type { ReactNode } from 'react';

import { Badge } from '@/shared/ui/badge';
import { TableCell, TableRow } from '@/shared/ui/table';
import type { Capture } from '../types/capture.type';
import {
  formatCaptureDuration,
  formatCaptureInstant,
  formatCaptureName,
  formatHuntName,
  formatPartyLevelRange,
  heterogeneityReasonLabel,
} from '../utils/capture-format.util';

interface CaptureRowProps {
  capture: Capture;
  /**
   * The page passes its router `Link` in here so the row itself stays router-free — a component
   * test renders it without mounting a route tree, and the hunt name falls back to plain text.
   */
  children?: ReactNode;
  /**
   * The rename control, passed in for the same reason as the link: it drives a mutation, and a
   * component may not reach the generated client. Omitted, the cell is the name as plain text.
   */
  nameCell?: ReactNode;
  /** The delete control, on the same terms. */
  actions?: ReactNode;
}

/** One capture in the list: what it covers, and whether it can be trusted against another. */
export function CaptureRow({ capture, children, nameCell, actions }: CaptureRowProps) {
  const huntName = formatHuntName(capture);
  const partyLevels = formatPartyLevelRange(capture.partyLevelRange);

  return (
    <TableRow aria-label={`${huntName} capture`}>
      <TableCell className="font-medium">{nameCell ?? formatCaptureName(capture)}</TableCell>
      <TableCell className="font-medium">{children ?? huntName}</TableCell>
      <TableCell className="text-muted-foreground">
        {formatCaptureInstant(capture.startedAt)}
      </TableCell>
      <TableCell>{formatCaptureDuration(capture)}</TableCell>
      <TableCell>
        {partyLevels === null ? (
          <span className="text-muted-foreground">not snapshotted</span>
        ) : (
          <Badge variant="outline">{partyLevels}</Badge>
        )}
      </TableCell>
      <TableCell>
        {capture.isHeterogeneous ? <HeterogeneityWarning capture={capture} /> : <ConsistentBadge />}
      </TableCell>
      <TableCell>{actions}</TableCell>
    </TableRow>
  );
}

function ConsistentBadge() {
  return <Badge variant="secondary">consistent</Badge>;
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
