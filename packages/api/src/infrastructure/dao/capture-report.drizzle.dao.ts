import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type {
  CaptureReportDao,
  CaptureReportReadModel,
  ReportCharacterReadModel,
  ReportSegmentReadModel,
} from '../../application/dao/capture-report.dao';
import { capture, captureStat } from '../../config/database/schemas/capture.schema';
import { character } from '../../config/database/schemas/character.schema';
import { hunt } from '../../config/database/schemas/hunt.schema';
import type { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import type { Element } from '../../domain/value-object/element.enum';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/** Every capture reports all three, in this order, however empty a segment turns out to be. */
const SEGMENTS = [CaptureSegment.BOSS, CaptureSegment.TRASH, CaptureSegment.ALL];

type StatRowType = {
  captureId: number;
  name: string | null;
  kind: string;
  huntName: string | null;
  startedAt: Date;
  endedAt: Date | null;
  isHeterogeneous: boolean;
  reason: string | null;
  heterogeneousAt: Date | null;
  segment: string | null;
  characterId: number | null;
  characterName: string | null;
  vocation: string | null;
  element: string | null;
  damage: number | null;
  hits: number | null;
  crits: number | null;
  kills: number | null;
  healingDone: number | null;
  healingReceived: number | null;
  damageTaken: number | null;
  manaRestored: number | null;
  manaDrained: number | null;
  durationMs: number | null;
  xp: number | null;
  gold: number | null;
};

/**
 * Reads **only** `capture_stat`, joined to `capture`, `character` and `hunt`. It must never touch
 * `combat_event` or `wave_stat`: those were aggregated once at ingest precisely so a report is a
 * scan of a few dozen rows rather than of 34,000.
 *
 * The whole report is **one** query — not one per segment, not one per character. The join is a
 * `LEFT JOIN` from `capture` so that an existing capture with no stats still returns its header,
 * and an unknown id returns nothing at all; that is the difference the 404 turns on.
 */
@Injectable()
export class DrizzleCaptureReportDao implements CaptureReportDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async findReport(captureId: number): Promise<CaptureReportReadModel | undefined> {
    const rows = await this.handle
      .select({
        captureId: capture.id,
        name: capture.name,
        kind: capture.kind,
        huntName: hunt.name,
        startedAt: capture.startedAt,
        endedAt: capture.endedAt,
        isHeterogeneous: capture.isHeterogeneous,
        reason: capture.heterogeneityReason,
        heterogeneousAt: capture.heterogeneousAt,
        segment: captureStat.segment,
        characterId: captureStat.characterId,
        characterName: character.name,
        vocation: character.vocation,
        element: captureStat.element,
        damage: captureStat.damage,
        hits: captureStat.hits,
        crits: captureStat.crits,
        kills: captureStat.kills,
        healingDone: captureStat.healingDone,
        healingReceived: captureStat.healingReceived,
        damageTaken: captureStat.damageTaken,
        manaRestored: captureStat.manaRestored,
        manaDrained: captureStat.manaDrained,
        durationMs: captureStat.durationMs,
        xp: captureStat.xp,
        gold: captureStat.gold,
      })
      .from(capture)
      .leftJoin(hunt, eq(capture.huntId, hunt.id))
      .leftJoin(captureStat, eq(captureStat.captureId, capture.id))
      .leftJoin(character, eq(character.id, captureStat.characterId))
      .where(eq(capture.id, captureId));

    const header = rows[0];

    if (header === undefined) return undefined;

    return {
      id: header.captureId,
      name: header.name,
      kind: header.kind as CaptureKind,
      huntName: header.huntName,
      startedAt: header.startedAt,
      endedAt: header.endedAt,
      isHeterogeneous: header.isHeterogeneous,
      reason: header.reason as HeterogeneityReason | null,
      heterogeneousAt: header.heterogeneousAt,
      segments: SEGMENTS.map((segment) => this.toSegment(segment, rows)),
    };
  }

  private toSegment(segment: CaptureSegment, rows: StatRowType[]): ReportSegmentReadModel {
    const inSegment = rows.filter((row) => row.segment === segment);
    // `duration_ms`, `xp` and `gold` are party-level and live only on the `character_id IS NULL`
    // row, so they are read from there rather than summed across the roster.
    const party = inSegment.find((row) => row.characterId === null);

    return {
      segment,
      durationMs: party?.durationMs ?? 0,
      xp: party?.xp ?? 0,
      gold: party?.gold ?? 0,
      characters: this.toCharacters(inSegment.filter((row) => row.characterId !== null)),
    };
  }

  /**
   * Folds a segment's rows into one entry per character. A character's measures are split across
   * an `element IS NULL` row (healing, restored mana) and one row per element (damage, hits,
   * crits, kills, damage taken, drained mana) — each measure is non-zero in exactly one family, so
   * the totals are a plain sum with no per-measure filter.
   */
  private toCharacters(rows: StatRowType[]): ReportCharacterReadModel[] {
    const byCharacter = new Map<number, ReportCharacterReadModel>();

    for (const row of rows) {
      const characterId = row.characterId as number;
      const entry = byCharacter.get(characterId) ?? {
        characterId,
        name: row.characterName ?? '',
        vocation: row.vocation as Vocation,
        damage: 0,
        hits: 0,
        crits: 0,
        kills: 0,
        healingDone: 0,
        healingReceived: 0,
        damageTaken: 0,
        manaRestored: 0,
        manaDrained: 0,
        elements: [],
      };

      entry.damage += row.damage ?? 0;
      entry.hits += row.hits ?? 0;
      entry.crits += row.crits ?? 0;
      entry.kills += row.kills ?? 0;
      entry.healingDone += row.healingDone ?? 0;
      entry.healingReceived += row.healingReceived ?? 0;
      entry.damageTaken += row.damageTaken ?? 0;
      entry.manaRestored += row.manaRestored ?? 0;
      entry.manaDrained += row.manaDrained ?? 0;

      if (row.element !== null) {
        entry.elements.push({
          element: row.element as Element,
          damage: row.damage ?? 0,
          hits: row.hits ?? 0,
          crits: row.crits ?? 0,
          kills: row.kills ?? 0,
          damageTaken: row.damageTaken ?? 0,
          manaDrained: row.manaDrained ?? 0,
        });
      }

      byCharacter.set(characterId, entry);
    }

    return [...byCharacter.values()].sort((left, right) => right.damage - left.damage);
  }
}
