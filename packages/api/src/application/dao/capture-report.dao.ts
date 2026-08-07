import type { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import type { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import type { Element } from '../../domain/value-object/element.enum';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The read side of a single capture's analytics. Every number here is already materialized in
 * `capture_stat` at ingest, so this reads one table — it never touches `combat_event` or
 * `wave_stat`, which is the whole point of rolling up at load time.
 *
 * Counters only. Ratios (damage share, crit rate, per-hour rates) are derived by the use case and
 * are deliberately not stored: one place for each number to be wrong instead of two.
 */

export const CAPTURE_REPORT_DAO = Symbol('CaptureReportDao');

/** One element's slice of a character's output within a segment. */
export interface ReportElementReadModel {
  element: Element;
  damage: number;
  hits: number;
  crits: number;
  kills: number;
  damageTaken: number;
  manaDrained: number;
}

export interface ReportCharacterReadModel {
  characterId: number;
  name: string;
  vocation: Vocation;
  /** Totals across every element, plus the measures that carry no element at all. */
  damage: number;
  hits: number;
  crits: number;
  kills: number;
  healingDone: number;
  healingReceived: number;
  damageTaken: number;
  manaRestored: number;
  manaDrained: number;
  elements: ReportElementReadModel[];
}

export interface ReportSegmentReadModel {
  segment: CaptureSegment;
  /**
   * Summed wave spans, not capture wall-clock — idle time between waves is not hunting time. It is
   * a party-level fact, which is why it sits on the segment rather than on a character.
   */
  durationMs: number;
  xp: number;
  gold: number;
  characters: ReportCharacterReadModel[];
}

export interface CaptureReportReadModel {
  id: number;
  /** The operator's label. Null when the run was never named — a label, never an identity. */
  name: string | null;
  /** What the file recorded. A `boss_run` has no hunt, so its `huntName` is null by nature. */
  kind: CaptureKind;
  huntName: string | null;
  startedAt: Date;
  endedAt: Date | null;
  isHeterogeneous: boolean;
  reason: HeterogeneityReason | null;
  heterogeneousAt: Date | null;
  /** Always all three of `boss`, `trash` and `all` — a capture with no boss wave gets zeroes. */
  segments: ReportSegmentReadModel[];
}

export interface CaptureReportDao {
  /** Null when no capture carries that id — the use case turns that into a 404. */
  findReport(captureId: number): Promise<CaptureReportReadModel | undefined>;
}
