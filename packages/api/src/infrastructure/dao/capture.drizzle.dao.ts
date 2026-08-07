import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';

import type {
  CaptureDao,
  CaptureIdentityReadModel,
  CaptureListItemReadModel,
  PartyLevelRangeReadModel,
} from '../../application/dao/capture.dao';
import { capture, captureMember } from '../../config/database/schemas/capture.schema';
import { characterSnapshot } from '../../config/database/schemas/character.schema';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';

@Injectable()
export class DrizzleCaptureDao implements CaptureDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async findIdentity(captureId: number): Promise<CaptureIdentityReadModel | undefined> {
    const rows = await this.handle
      .select({ fileSha256: capture.fileSha256 })
      .from(capture)
      .where(eq(capture.id, captureId))
      .limit(1);

    return rows[0];
  }

  async listCaptures(): Promise<CaptureListItemReadModel[]> {
    const rows = await this.handle
      .select({
        id: capture.id,
        name: capture.name,
        kind: capture.kind,
        huntName: hunt.name,
        startedAt: capture.startedAt,
        endedAt: capture.endedAt,
        isHeterogeneous: capture.isHeterogeneous,
        reason: capture.heterogeneityReason,
        heterogeneousAt: capture.heterogeneousAt,
        userscriptVersion: capture.userscriptVersion,
      })
      .from(capture)
      .leftJoin(hunt, eq(capture.huntId, hunt.id))
      .orderBy(desc(capture.startedAt), desc(capture.id));

    const levelRanges = await this.partyLevelRanges();

    return rows.map((row) => ({
      ...row,
      kind: row.kind as CaptureKind,
      reason: row.reason as HeterogeneityReason | null,
      partyLevelRange: levelRanges.get(row.id) ?? null,
    }));
  }

  /**
   * Every capture's party level span in **one** query, keyed by capture id — never one round trip
   * per capture, which is what a list endpoint over a growing table cannot afford.
   *
   * `DISTINCT ON (capture_id, character_id)` with the matching `ORDER BY` picks each member's most
   * recent snapshot at or before the capture started; the min/max across those rows is the range.
   * A member with no snapshot before the capture contributes nothing, and a capture where that is
   * true of every member is simply absent from the map — the caller reads that as a null range.
   */
  private async partyLevelRanges(): Promise<Map<number, PartyLevelRangeReadModel>> {
    const rows = await this.handle
      .selectDistinctOn([captureMember.captureId, captureMember.characterId], {
        captureId: captureMember.captureId,
        level: characterSnapshot.level,
      })
      .from(captureMember)
      .innerJoin(capture, eq(capture.id, captureMember.captureId))
      .innerJoin(
        characterSnapshot,
        and(
          eq(characterSnapshot.characterId, captureMember.characterId),
          lte(characterSnapshot.capturedAt, capture.startedAt),
        ),
      )
      .orderBy(
        captureMember.captureId,
        captureMember.characterId,
        desc(characterSnapshot.capturedAt),
        desc(characterSnapshot.id),
      );

    const ranges = new Map<number, PartyLevelRangeReadModel>();

    for (const row of rows) {
      const current = ranges.get(row.captureId);

      ranges.set(
        row.captureId,
        current === undefined
          ? { min: row.level, max: row.level }
          : { min: Math.min(current.min, row.level), max: Math.max(current.max, row.level) },
      );
    }

    return ranges;
  }
}
