import type { Capture, CaptureHeterogeneityReason, PartyLevelRange } from '../types/capture.type';

/** Why the numbers inside a capture may not compare, in the user's words rather than the enum's. */
const HETEROGENEITY_REASON_LABEL: Record<CaptureHeterogeneityReason, string> = {
  levelup: 'level up',
  imbuement_expiry: 'imbuement expiry',
  build_change: 'build change',
};

export function heterogeneityReasonLabel(reason: CaptureHeterogeneityReason): string {
  return HETEROGENEITY_REASON_LABEL[reason] ?? reason;
}

/**
 * The hunt a capture covers. Shared because the page renders it inside the row's link and the row
 * renders it as plain text when there is no link — one fallback, not two.
 */
export function formatHuntName(capture: Pick<Capture, 'huntName' | 'kind'>): string {
  // A `boss_run` has no hunt and never will: it was fought outside every one of them. Its null is a
  // fact about the capture, not a gap in the reference data, so it must not read as "unknown".
  if (capture.kind === 'boss_run') return 'Boss run';

  return capture.huntName ?? 'Unknown hunt';
}

/**
 * What the row calls a capture: the operator's label, falling back to the hunt so no row renders
 * blank. A capture with neither is still identifiable by its start and duration.
 */
export function formatCaptureName(capture: Pick<Capture, 'name' | 'huntName' | 'kind'>): string {
  return capture.name ?? formatHuntName(capture);
}

/**
 * UTC to the minute, like the snapshot panel. A capture timestamp is read against the game's clock
 * and against other captures, never as local wall time.
 */
export function formatCaptureInstant(instant: string): string {
  const date = new Date(instant);

  if (Number.isNaN(date.getTime())) {
    return 'unknown';
  }

  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/**
 * The capture's window as `1h 58m`. A capture with no `endedAt` never closed, which is a fact worth
 * showing rather than hiding behind a dash — the file ends without a final frame.
 */
export function formatCaptureDuration(capture: Pick<Capture, 'startedAt' | 'endedAt'>): string {
  if (capture.endedAt === null) {
    return 'never closed';
  }

  const startedAt = new Date(capture.startedAt).getTime();
  const endedAt = new Date(capture.endedAt).getTime();

  if (Number.isNaN(startedAt) || Number.isNaN(endedAt) || endedAt < startedAt) {
    return 'unknown';
  }

  const totalMinutes = Math.floor((endedAt - startedAt) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (totalMinutes === 0) {
    return '< 1m';
  }

  return hours === 0 ? `${String(minutes)}m` : `${String(hours)}h ${String(minutes)}m`;
}

/**
 * The party's level span at the capture's start. A level party collapses to one number instead of
 * `120–120`; a party nobody had snapshotted yet gets no label at all, not a zero.
 */
export function formatPartyLevelRange(range: PartyLevelRange | null): string | null {
  if (range === null) {
    return null;
  }

  // No `party lvl` prefix: the column header already says what the number is, and repeating it on
  // every row cost more width than the number itself.
  return range.min === range.max ? String(range.min) : `${String(range.min)}–${String(range.max)}`;
}

/**
 * Which recorder generation produced the capture. Null for everything loaded before userscript
 * 2.7.0, which sent no `recorder-config` frame — the common case among existing rows, so it reads
 * as a dash rather than as a warning.
 */
export function formatUserscriptVersion(capture: Pick<Capture, 'userscriptVersion'>): string {
  return capture.userscriptVersion ?? '-';
}
