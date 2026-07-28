import {
  formatCaptureDuration,
  formatCaptureInstant,
  formatPartyLevelRange,
  heterogeneityReasonLabel,
} from '../utils/capture-format.util';
import type { Capture } from '../types/capture.type';

interface CaptureRowProps {
  capture: Capture;
}

/**
 * One capture in the list: what it covers, and whether it can be trusted against another. Renders
 * from props alone so the page above it owns the query.
 */
export function CaptureRow({ capture }: CaptureRowProps) {
  const huntName = capture.huntName ?? 'Unknown hunt';
  const partyLevels = formatPartyLevelRange(capture.partyLevelRange);

  return (
    <article
      aria-label={`${huntName} capture`}
      className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-5"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold">{huntName}</h2>
        <p className="text-sm text-neutral-400">{formatCaptureDuration(capture)}</p>
        {partyLevels !== null && <p className="text-sm text-neutral-400">{partyLevels}</p>}
        <p className="ml-auto text-xs text-neutral-500">
          started {formatCaptureInstant(capture.startedAt)}
        </p>
      </header>

      {capture.isHeterogeneous && <HeterogeneityWarning capture={capture} />}
    </article>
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
    <output className="mt-4 block rounded border border-amber-900/60 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
      State changed mid-capture
      {capture.reason !== null && <> — {heterogeneityReasonLabel(capture.reason)}</>}
      {changedAt !== null && <> at {changedAt}</>}. Comparing these numbers against another capture
      may mislead.
    </output>
  );
}
