import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  CHARACTER_DAO,
  type CharacterBracketReadModel,
  type CharacterDao,
} from '../dao/character.dao';

/** Twin of the `HeterogeneityReason` Postgres enum — values byte-identical, declarations separate. */
export enum HeterogeneityReason {
  LEVELUP = 'levelup',
  IMBUEMENT_EXPIRY = 'imbuement_expiry',
  BUILD_CHANGE = 'build_change',
}

export interface SnapshotLinkType {
  /** The latest snapshot at or before the capture started, across the party. Null when none exists. */
  startSnapshotId: number | null;
  /** The earliest snapshot at or after the capture ended. Null when none exists. */
  endSnapshotId: number | null;
  isHeterogeneous: boolean;
  reason: HeterogeneityReason | null;
  heterogeneousAt: Date | null;
}

export interface LinkSnapshotsInputType {
  startedAt: Date;
  endedAt: Date | undefined;
  /** The instants of any `levelup` events in the capture — the strongest heterogeneity evidence. */
  levelupAt: Date[];
}

/**
 * Decides which character snapshots a capture sits between, and whether the party's state held
 * still for its whole window.
 *
 * This is a **service the load use case calls**, not a use case of its own: a use case never
 * imports another use case (non-negotiable 2 / gotcha #4), and linking has to happen inside the
 * same load, so it cannot be a second command.
 *
 * The decision it implements is roadmap 04's resolved blocker — **flag, do not split**. A capture
 * whose build moved stays one row carrying the reason and the instant it moved, so a query can
 * window or exclude it; splitting was rejected because it fractures wave boundaries that straddle
 * the event.
 */
@Injectable()
export class SnapshotLinkingService {
  private readonly logger = new Logger(SnapshotLinkingService.name);

  constructor(@Inject(CHARACTER_DAO) private readonly characters: CharacterDao) {}

  async link(input: LinkSnapshotsInputType): Promise<SnapshotLinkType> {
    // A capture with no end never closed; treat its start as the whole window.
    const endedAt = input.endedAt ?? input.startedAt;
    const brackets = await this.characters.listSnapshotBrackets(input.startedAt, endedAt);

    this.warnOnMissingSides(brackets);

    return {
      startSnapshotId: this.tightestStart(brackets),
      endSnapshotId: this.tightestEnd(brackets),
      ...this.detectHeterogeneity(brackets, input.levelupAt),
    };
  }

  /**
   * A levelup is decisive on its own — it is a state change the capture itself witnessed, and it
   * carries an exact instant. Otherwise the `build_hash` on either side of the window decides:
   * an imbuement expiring shows up here too, because `ms_remaining` is outside the hash but the
   * imbuement's disappearance is not.
   */
  private detectHeterogeneity(
    brackets: CharacterBracketReadModel[],
    levelupAt: Date[],
  ): Pick<SnapshotLinkType, 'isHeterogeneous' | 'reason' | 'heterogeneousAt'> {
    const [firstLevelup] = [...levelupAt].sort((left, right) => left.getTime() - right.getTime());

    if (firstLevelup !== undefined) {
      return {
        isHeterogeneous: true,
        reason: HeterogeneityReason.LEVELUP,
        heterogeneousAt: firstLevelup,
      };
    }

    const changed = brackets.find(
      (bracket) =>
        bracket.before !== undefined &&
        bracket.after !== undefined &&
        bracket.before.buildHash !== bracket.after.buildHash,
    );

    if (changed === undefined) {
      return { isHeterogeneous: false, reason: null, heterogeneousAt: null };
    }

    this.logger.warn('A party build changed across the capture window', {
      characterId: changed.characterId,
      beforeHash: changed.before?.buildHash,
      afterHash: changed.after?.buildHash,
    });

    return {
      isHeterogeneous: true,
      reason: HeterogeneityReason.BUILD_CHANGE,
      // The change is only known to have happened somewhere before the closing snapshot.
      heterogeneousAt: changed.after?.capturedAt ?? null,
    };
  }

  /** The latest "before" across the party — the snapshot closest to the capture's start. */
  private tightestStart(brackets: CharacterBracketReadModel[]): number | null {
    const candidates = brackets.flatMap((bracket) => bracket.before ?? []);

    if (candidates.length === 0) return null;

    return candidates.reduce((latest, each) =>
      each.capturedAt > latest.capturedAt ? each : latest,
    ).snapshotId;
  }

  /** The earliest "after" across the party — the snapshot closest to the capture's end. */
  private tightestEnd(brackets: CharacterBracketReadModel[]): number | null {
    const candidates = brackets.flatMap((bracket) => bracket.after ?? []);

    if (candidates.length === 0) return null;

    return candidates.reduce((earliest, each) =>
      each.capturedAt < earliest.capturedAt ? each : earliest,
    ).snapshotId;
  }

  /**
   * A capture with no snapshot on one side is loadable — the waves and events are still worth
   * having — so the FK stays null and the gap is logged rather than thrown.
   */
  private warnOnMissingSides(brackets: CharacterBracketReadModel[]): void {
    const missingBefore = brackets.filter((bracket) => bracket.before === undefined);
    const missingAfter = brackets.filter((bracket) => bracket.after === undefined);

    if (missingBefore.length > 0) {
      this.logger.warn('No character snapshot precedes this capture', {
        characterIds: missingBefore.map((bracket) => bracket.characterId),
      });
    }

    if (missingAfter.length > 0) {
      this.logger.warn('No character snapshot follows this capture', {
        characterIds: missingAfter.map((bracket) => bracket.characterId),
      });
    }
  }
}
