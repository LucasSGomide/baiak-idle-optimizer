import {
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { asc, desc, eq, inArray } from 'drizzle-orm';

import {
  attackTick,
  capture,
  captureMember,
  castEvent,
  combatEvent,
  levelupEvent,
  wave,
  yieldEvent,
} from '../../config/database/schemas/capture.schema';
import type {
  HETEROGENEITY_REASON_VALUES,
  MEMBER_RESOLUTION_VALUES,
} from '../../config/database/schemas/enums.schema';
import { gameSnapshot } from '../../config/database/schemas/game-snapshot.schema';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { monster } from '../../config/database/schemas/monster.schema';
import { DATABASE, type AppDatabase } from '../../config/modules/database.module';
import type { Capture } from '../../domain/aggregate/capture.aggregate';
import type {
  AttributedCombatEventType,
  AttributedFxEventsType,
  CaptureMemberType,
  CaptureRepository,
  CaptureSnapshotLinksType,
  SaveCaptureResultType,
  SaveFxEventsResultType,
} from '../../domain/repository/capture.repository';
import {
  toAttackTickValues,
  toCaptureValues,
  toCastEventValues,
  toCombatEventValues,
  toLevelupEventValues,
  toWaveValues,
  toYieldEventValues,
} from './capture.mapper';

type MemberResolutionType = (typeof MEMBER_RESOLUTION_VALUES)[number];
type HeterogeneityReasonType = (typeof HETEROGENEITY_REASON_VALUES)[number];

type TransactionType = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

/**
 * ~500 waves per capture is far past the point where row-at-a-time inserts matter, so waves go in
 * chunked multi-row inserts. The chunk size keeps each statement well under Postgres's 65535
 * bind-parameter ceiling, which six columns per wave would otherwise hit at ~10,900 rows.
 */
const WAVE_INSERT_CHUNK = 1000;

/** Same ceiling, thirteen columns per combat event — ~34k rows land in about seventeen statements. */
const COMBAT_EVENT_INSERT_CHUNK = 2000;

/** The `fx` tables are narrower still; one chunk size for all four keeps the batching uniform. */
const FX_INSERT_CHUNK = 2000;

@Injectable()
export class DrizzleCaptureRepository implements CaptureRepository {
  private readonly logger = new Logger(DrizzleCaptureRepository.name);

  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  async findIdBySha256(sha256: string): Promise<number | undefined> {
    try {
      const rows = await this.db
        .select({ id: capture.id })
        .from(capture)
        .where(eq(capture.fileSha256, sha256))
        .limit(1);

      return rows[0]?.id;
    } catch (error) {
      throw this.rethrow(error, 'Failed to look up capture by sha256', { sha256 });
    }
  }

  async save(source: Capture): Promise<SaveCaptureResultType> {
    try {
      return await this.db.transaction(async (tx) => {
        const gameSnapshotId = await this.latestGameSnapshotId(tx);
        const huntId = await this.resolveHuntId(tx, source.huntGameKey);

        const rows = await tx
          .insert(capture)
          .values({ ...toCaptureValues(source), gameSnapshotId, huntId })
          .returning({ id: capture.id });
        const [row] = rows;

        if (row === undefined) {
          throw new InternalServerErrorException('Capture insert returned no row');
        }

        const waveCount = await this.insertWaves(tx, source, row.id);

        return { captureId: row.id, waveCount };
      });
    } catch (error) {
      throw this.rethrow(error, 'Failed to persist capture', { sha256: source.fileSha256 });
    }
  }

  async saveCombatEvents(captureId: number, events: AttributedCombatEventType[]): Promise<number> {
    if (events.length === 0) return 0;

    try {
      return await this.db.transaction(async (tx) => {
        const waveIds = await this.waveIdsInOrder(tx, captureId);
        const monsterIdByName = await this.resolveMonsterIds(tx, events);

        const values = events.flatMap((attributed) => {
          const waveId = waveIds[attributed.waveIndex];

          if (waveId === undefined) return [];

          return [
            toCombatEventValues(
              attributed.event,
              waveId,
              attributed.characterId,
              monsterIdByName.get(attributed.event.foeName ?? '') ?? null,
            ),
          ];
        });

        for (let index = 0; index < values.length; index += COMBAT_EVENT_INSERT_CHUNK) {
          await tx
            .insert(combatEvent)
            .values(values.slice(index, index + COMBAT_EVENT_INSERT_CHUNK));
        }

        return values.length;
      });
    } catch (error) {
      throw this.rethrow(error, 'Failed to persist combat events', {
        captureId,
        eventCount: events.length,
      });
    }
  }

  async linkSnapshots(captureId: number, links: CaptureSnapshotLinksType): Promise<void> {
    try {
      await this.db
        .update(capture)
        .set({
          startSnapshotId: links.startSnapshotId,
          endSnapshotId: links.endSnapshotId,
          isHeterogeneous: links.isHeterogeneous,
          heterogeneityReason: links.reason as HeterogeneityReasonType | null,
          heterogeneousAt: links.heterogeneousAt,
        })
        .where(eq(capture.id, captureId));
    } catch (error) {
      throw this.rethrow(error, 'Failed to link capture snapshots', { captureId });
    }
  }

  async saveMembers(captureId: number, members: CaptureMemberType[]): Promise<number> {
    if (members.length === 0) return 0;

    try {
      await this.db.insert(captureMember).values(
        members.map((member) => ({
          captureId,
          memberId: member.memberId,
          characterId: member.characterId,
          resolvedBy: member.resolvedBy as MemberResolutionType,
          voteCount: member.voteCount,
        })),
      );

      return members.length;
    } catch (error) {
      throw this.rethrow(error, 'Failed to persist capture members', { captureId });
    }
  }

  async saveFxEvents(
    captureId: number,
    events: AttributedFxEventsType,
  ): Promise<SaveFxEventsResultType> {
    try {
      return await this.db.transaction(async (tx) => {
        const waveIds = await this.waveIdsInOrder(tx, captureId);
        const waveIdAt = (index: number): number | undefined => waveIds[index];

        const castValues = events.casts.flatMap(({ event, waveIndex, characterId }) => {
          const waveId = waveIdAt(waveIndex);

          return waveId === undefined ? [] : [toCastEventValues(event, waveId, characterId)];
        });
        const tickValues = events.attackTicks.flatMap(({ event, waveIndex, characterId }) => {
          const waveId = waveIdAt(waveIndex);

          return waveId === undefined ? [] : [toAttackTickValues(event, waveId, characterId)];
        });
        const yieldValues = events.yields.flatMap(({ event, waveIndex }) => {
          const waveId = waveIdAt(waveIndex);

          return waveId === undefined ? [] : [toYieldEventValues(event, waveId)];
        });
        const levelupValues = events.levelups.flatMap(({ event, waveIndex, characterId }) => {
          const waveId = waveIdAt(waveIndex);

          return waveId === undefined ? [] : [toLevelupEventValues(event, waveId, characterId)];
        });

        await this.insertChunked(castValues, (chunk) => tx.insert(castEvent).values(chunk));
        await this.insertChunked(tickValues, (chunk) => tx.insert(attackTick).values(chunk));
        await this.insertChunked(yieldValues, (chunk) => tx.insert(yieldEvent).values(chunk));
        await this.insertChunked(levelupValues, (chunk) => tx.insert(levelupEvent).values(chunk));

        return {
          castCount: castValues.length,
          attackTickCount: tickValues.length,
          yieldCount: yieldValues.length,
          levelupCount: levelupValues.length,
        };
      });
    } catch (error) {
      throw this.rethrow(error, 'Failed to persist fx events', { captureId });
    }
  }

  /**
   * Multi-row inserts in fixed chunks, keeping each statement under Postgres's 65535 bind-parameter
   * ceiling. The tables here are far smaller than `combat_event` — ~7k casts and ~6k ticks per
   * capture — but the same shape avoids a second batching strategy to reason about.
   */
  private async insertChunked<V>(
    values: V[],
    insert: (chunk: V[]) => Promise<unknown>,
  ): Promise<void> {
    for (let index = 0; index < values.length; index += FX_INSERT_CHUNK) {
      await insert(values.slice(index, index + FX_INSERT_CHUNK));
    }
  }

  /**
   * Wave ids in announcement order, which is the order `Capture.waves` produced and therefore what
   * `waveIndex` refers to. Ordered by start instant rather than by `(cycle, wave_no)` so the
   * mapping stays correct even if the game ever announces a stage out of sequence.
   */
  private async waveIdsInOrder(tx: TransactionType, captureId: number): Promise<number[]> {
    const rows = await tx
      .select({ id: wave.id })
      .from(wave)
      .where(eq(wave.captureId, captureId))
      .orderBy(asc(wave.startedAt), asc(wave.id));

    return rows.map((row) => row.id);
  }

  /**
   * One lookup for the capture's distinct foe names. Boss variants append ` Boss` and have no
   * `monster` row, so they simply miss and keep a null `monster_id` (doc 12).
   */
  private async resolveMonsterIds(
    tx: TransactionType,
    events: AttributedCombatEventType[],
  ): Promise<Map<string, number>> {
    const names = [...new Set(events.flatMap((each) => each.event.foeName ?? []))];

    if (names.length === 0) return new Map();

    const rows = await tx
      .select({ id: monster.id, name: monster.name })
      .from(monster)
      .where(inArray(monster.name, names));

    return new Map(rows.map((row) => [row.name, row.id]));
  }

  private async insertWaves(
    tx: TransactionType,
    source: Capture,
    captureId: number,
  ): Promise<number> {
    const values = source.waves.map((each) => toWaveValues(each, captureId));

    for (let index = 0; index < values.length; index += WAVE_INSERT_CHUNK) {
      await tx.insert(wave).values(values.slice(index, index + WAVE_INSERT_CHUNK));
    }

    return values.length;
  }

  /** The capture is judged against the server state live when it was recorded. */
  private async latestGameSnapshotId(tx: TransactionType): Promise<number> {
    const rows = await tx
      .select({ id: gameSnapshot.id })
      .from(gameSnapshot)
      .orderBy(desc(gameSnapshot.id))
      .limit(1);
    const [row] = rows;

    if (row === undefined) {
      throw new NotFoundException(
        'No game_snapshot row exists — run db:seed:reference before loading a capture',
      );
    }

    return row.id;
  }

  /**
   * An unknown hunt key is data drift, not a load failure: the capture is still worth every event
   * in it, so the FK stays null and the gap is logged with enough context to seed the hunt later.
   */
  private async resolveHuntId(
    tx: TransactionType,
    gameKey: string | undefined,
  ): Promise<number | null> {
    if (gameKey === undefined) return null;

    const rows = await tx
      .select({ id: hunt.id })
      .from(hunt)
      .where(eq(hunt.gameKey, gameKey))
      .limit(1);
    const [row] = rows;

    if (row === undefined) {
      this.logger.warn('Capture names a hunt with no reference row', { gameKey });
      return null;
    }

    return row.id;
  }

  private rethrow(error: unknown, message: string, context: Record<string, unknown>): Error {
    if (error instanceof HttpException) return error;

    this.logger.error(message, { ...context, error });
    return new InternalServerErrorException(message);
  }
}
