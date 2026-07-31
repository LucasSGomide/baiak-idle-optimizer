import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, lte } from 'drizzle-orm';

import type { RunPairDao } from '../../application/dao/run-pair.dao';
import { capture, captureMember } from '../../config/database/schemas/capture.schema';
import { characterSnapshot, snapshotTalent } from '../../config/database/schemas/character.schema';
import { talentNode } from '../../config/database/schemas/talent-node.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { RunSidePropsType } from '../../domain/value-object/run-pair-comparability.vo';

/**
 * **Every build here is resolved by `character_snapshot.created_at`, never `captured_at`.**
 *
 * `captured_at` is overwritten each time a build dedupes, so a snapshot's timestamp drifts forward
 * to whenever it was last *seen* — on 2026-07-31 that put snapshot 10 at 18:57, later than the two
 * captures storing it as their start. Ordering by it would resolve a run to a build that did not
 * exist yet. `created_at` is written once, when the build first appeared, and is the only stable
 * answer to "what was this character running at that moment".
 *
 * `capture.start_snapshot_id` is not used for this: it holds a **single** snapshot — whichever party
 * member happened to snapshot last — so it names an arbitrary character rather than the party. It
 * is still read, and still compared between the two sides, because two captures sharing it is the
 * recorded signal that a respec went unwitnessed.
 */
@Injectable()
export class DrizzleRunPairDao implements RunPairDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async findRunSide(captureId: number): Promise<RunSidePropsType | undefined> {
    const headers = await this.handle
      .select({
        captureId: capture.id,
        huntId: capture.huntId,
        gameSnapshotId: capture.gameSnapshotId,
        startSnapshotId: capture.startSnapshotId,
        startedAt: capture.startedAt,
        isHeterogeneous: capture.isHeterogeneous,
      })
      .from(capture)
      .where(eq(capture.id, captureId));

    const header = headers[0];

    if (header === undefined) return undefined;

    const members = await this.handle
      .select({ characterId: captureMember.characterId })
      .from(captureMember)
      .where(eq(captureMember.captureId, captureId));

    const memberCharacterIds = members.map((member) => member.characterId);
    const snapshots = await this.buildsAt(memberCharacterIds, header.startedAt);
    const ranksBySnapshotId = await this.ranksFor(snapshots.map((each) => each.snapshotId));

    return {
      captureId: header.captureId,
      huntId: header.huntId,
      gameSnapshotId: header.gameSnapshotId,
      startSnapshotId: header.startSnapshotId,
      isHeterogeneous: header.isHeterogeneous,
      memberCharacterIds,
      levelByCharacterId: Object.fromEntries(
        snapshots.map((each) => [each.characterId, each.level]),
      ),
      ranksByCharacterId: Object.fromEntries(
        snapshots.map((each) => [each.characterId, ranksBySnapshotId[each.snapshotId] ?? {}]),
      ),
    };
  }

  /**
   * Each member's most recently *created* snapshot at or before the run started — the build in
   * force when it began. Dedupe means an unchanged build creates no new row, so the newest row at
   * or before the instant is the answer whether it was written seconds or hours earlier.
   */
  private async buildsAt(characterIds: number[], startedAt: Date) {
    if (characterIds.length === 0) return [];

    return this.handle
      .selectDistinctOn([characterSnapshot.characterId], {
        characterId: characterSnapshot.characterId,
        snapshotId: characterSnapshot.id,
        level: characterSnapshot.level,
      })
      .from(characterSnapshot)
      .where(
        and(
          inArray(characterSnapshot.characterId, characterIds),
          lte(characterSnapshot.createdAt, startedAt),
        ),
      )
      .orderBy(characterSnapshot.characterId, desc(characterSnapshot.createdAt));
  }

  /** Ranks keyed by the node's **game key**, which is what a talent allocation speaks. */
  private async ranksFor(snapshotIds: number[]): Promise<Record<number, Record<string, number>>> {
    if (snapshotIds.length === 0) return {};

    const rows = await this.handle
      .select({
        snapshotId: snapshotTalent.snapshotId,
        gameKey: talentNode.gameKey,
        rank: snapshotTalent.rank,
      })
      .from(snapshotTalent)
      .innerJoin(talentNode, eq(talentNode.id, snapshotTalent.nodeId))
      .where(inArray(snapshotTalent.snapshotId, snapshotIds));

    const bySnapshot: Record<number, Record<string, number>> = {};

    for (const row of rows) {
      bySnapshot[row.snapshotId] = { ...bySnapshot[row.snapshotId], [row.gameKey]: row.rank };
    }

    return bySnapshot;
  }
}
