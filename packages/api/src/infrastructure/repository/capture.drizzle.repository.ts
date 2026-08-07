import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';

import {
  attackTick,
  capture,
  captureMember,
  captureStat,
  castEvent,
  combatEvent,
  levelupEvent,
  wave,
  waveStat,
  yieldEvent,
} from '../../config/database/schemas/capture.schema';
import type {
  HETEROGENEITY_REASON_VALUES,
  MEMBER_RESOLUTION_VALUES,
} from '../../config/database/schemas/enums.schema';
import { gameSnapshot } from '../../config/database/schemas/game-snapshot.schema';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { monster } from '../../config/database/schemas/monster.schema';
import {
  DATABASE,
  withTransaction,
  type AppDatabase,
  type TransactionType,
} from '../../config/modules/database.module';
import { character } from '../../config/database/schemas/character.schema';
import type { Capture } from '../../domain/aggregate/capture.aggregate';
import type { CaptureRepository } from '../../domain/repository/capture.repository';
import type { Wave } from '../../domain/entity/wave.entity';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import {
  toAttackTickValues,
  toCapture,
  toCaptureValues,
  toCastEventValues,
  toCombatEventValues,
  toLevelupEventValues,
  toWaveValues,
  toYieldEventValues,
} from './capture.mapper';

type MemberResolutionType = (typeof MEMBER_RESOLUTION_VALUES)[number];
type HeterogeneityReasonType = (typeof HETEROGENEITY_REASON_VALUES)[number];

/** The `wave` rows just written, keyed by the aggregate's own `Wave` objects. */
type WaveIdMapType = Map<Wave, number | undefined>;

/** Every character, keyed the two ways a capture can name one. */
interface ResolvedCharactersType {
  idByVocation: Map<string, number>;
  idByName: Map<string, number>;
}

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

  async findBySha256(sha256: string): Promise<Capture | undefined> {
    try {
      const rows = await this.db
        .select()
        .from(capture)
        .leftJoin(hunt, eq(hunt.id, capture.huntId))
        .where(eq(capture.fileSha256, sha256))
        .limit(1);
      const row = rows[0];

      if (row === undefined) return undefined;

      const waveRows = await this.db
        .select()
        .from(wave)
        .where(eq(wave.captureId, row.capture.id))
        .orderBy(asc(wave.startedAt), asc(wave.id));

      return toCapture(
        { ...row.capture, kind: row.capture.kind as CaptureKind },
        row.hunt,
        waveRows,
      );
    } catch (error) {
      throw this.rethrow(error, 'Failed to look up capture by sha256', { sha256 });
    }
  }

  async rename(fileSha256: string, name: string | null): Promise<{ id: number }> {
    try {
      const rows = await this.db
        .update(capture)
        .set({ name })
        .where(eq(capture.fileSha256, fileSha256))
        .returning({ id: capture.id });
      const [row] = rows;

      if (row === undefined) {
        throw new NotFoundException(`No capture carries the sha256 ${fileSha256}`);
      }

      return row;
    } catch (error) {
      throw this.rethrow(error, 'Failed to rename capture', { fileSha256 });
    }
  }

  /**
   * One statement. Every child of `capture` — directly, or through `wave` — declares
   * `onDelete: 'cascade'`, so `wave`, `combat_event`, `cast_event`, `attack_tick`, `yield_event`,
   * `levelup_event`, `wave_stat`, `capture_member` and `capture_stat` all go with it.
   *
   * This also frees the row's `file_sha256`, so the same NDJSON can be loaded again. That is the
   * correct behaviour: the unique constraint exists to stop an accidental double-load, and a
   * deliberate delete-then-reload is the operator saying otherwise.
   */
  async deleteBySha256(fileSha256: string): Promise<{ id: number }> {
    try {
      const rows = await this.db
        .delete(capture)
        .where(eq(capture.fileSha256, fileSha256))
        .returning({ id: capture.id });
      const [row] = rows;

      if (row === undefined) {
        throw new NotFoundException(`No capture carries the sha256 ${fileSha256}`);
      }

      return row;
    } catch (error) {
      throw this.rethrow(error, 'Failed to delete capture', { fileSha256 });
    }
  }

  /**
   * The whole aggregate in one transaction, in the only order the two materialisations allow:
   * waves before the rows that reference them, `wave_stat` after the combat events it aggregates,
   * and `capture_stat` last, once `yield_event` exists to supply its `xp` and `gold`.
   */
  async save(source: Capture): Promise<Capture> {
    try {
      return await withTransaction(this.db, async (tx) => {
        const gameSnapshotId = await this.latestGameSnapshotId(tx);
        // A boss run carries no hunt at all — the aggregate already dropped the announcements that
        // named the wrong one — so there is nothing to resolve and nothing to refuse (roadmap 50).
        const huntId =
          source.kind === CaptureKind.BOSS_RUN
            ? null
            : await this.resolveHuntId(tx, source.huntGameKey, source.huntName);
        const links = source.snapshotLinks;

        const rows = await tx
          .insert(capture)
          .values({
            ...toCaptureValues(source),
            gameSnapshotId,
            huntId,
            startSnapshotId: links?.startSnapshotId ?? null,
            endSnapshotId: links?.endSnapshotId ?? null,
            isHeterogeneous: links?.isHeterogeneous ?? false,
            heterogeneityReason: (links?.reason ?? null) as HeterogeneityReasonType | null,
            heterogeneousAt: links?.heterogeneousAt ?? null,
          })
          .returning({ id: capture.id });
        const [row] = rows;

        if (row === undefined) {
          throw new InternalServerErrorException('Capture insert returned no row');
        }

        await this.writeDerived(tx, source, row.id);
        source.assignId(row.id);

        return source;
      });
    } catch (error) {
      throw this.rethrow(error, 'Failed to persist capture', { sha256: source.fileSha256 });
    }
  }

  /**
   * Re-derives a loaded capture from the same file. The row keeps its `id`, `name` and both
   * snapshot links; everything the loader computes is replaced.
   *
   * The delete leans on the same cascades `deleteBySha256` does — dropping the capture's waves
   * takes every combat, `fx` and `wave_stat` row under them — so the only children listed here are
   * the two that hang off the capture directly. `capture_stat` is one of them, which is what keeps
   * the rollups from surviving the events they summarise.
   */
  async reload(source: Capture): Promise<Capture | undefined> {
    try {
      return await withTransaction(this.db, async (tx) => {
        const rows = await tx
          .select({ id: capture.id })
          .from(capture)
          .where(eq(capture.fileSha256, source.fileSha256))
          .limit(1);
        const [row] = rows;

        if (row === undefined) return undefined;

        const captureId = row.id;
        const huntId =
          source.kind === CaptureKind.BOSS_RUN
            ? null
            : await this.resolveHuntId(tx, source.huntGameKey, source.huntName);

        await tx.delete(wave).where(eq(wave.captureId, captureId));
        await tx.delete(captureMember).where(eq(captureMember.captureId, captureId));
        await tx.delete(captureStat).where(eq(captureStat.captureId, captureId));

        // Only what the file decides. `name` and the two snapshot links are not in this list on
        // purpose — they are the half a re-load must never cost (CLAUDE.md).
        const { kind, filePath, userscriptVersion, recorderFxDrop, startedAt, endedAt } =
          toCaptureValues(source);

        await tx
          .update(capture)
          .set({ kind, filePath, userscriptVersion, recorderFxDrop, startedAt, endedAt, huntId })
          .where(eq(capture.id, captureId));

        await this.writeDerived(tx, source, captureId);
        source.assignId(captureId);

        return source;
      });
    } catch (error) {
      throw this.rethrow(error, 'Failed to re-load capture', { sha256: source.fileSha256 });
    }
  }

  /**
   * Every row derived from the file, in the only order the two materialisations allow: waves before
   * the rows that reference them, `wave_stat` after the combat events it aggregates, and
   * `capture_stat` last, once `yield_event` exists to supply its `xp` and `gold`.
   *
   * Shared by `save` and `reload` so a re-loaded capture cannot end up shaped differently from a
   * freshly loaded one.
   */
  private async writeDerived(
    tx: TransactionType,
    source: Capture,
    captureId: number,
  ): Promise<void> {
    await this.insertWaves(tx, source, captureId);
    const waveIds = await this.waveIdsInOrder(tx, captureId);
    const waveIdOf = new Map(source.waves.map((each, index) => [each, waveIds[index]]));

    const characters = await this.resolveCharacters(tx);
    await this.insertMembers(tx, source, captureId, characters);
    const characterIdByMember = await this.characterIdsByMember(tx, captureId);

    await this.insertCombatEvents(tx, source, waveIdOf, characters);
    await this.rollUpWaveStats(tx, captureId);

    await this.insertFxEvents(tx, source, waveIdOf, characterIdByMember);

    // The last write of the load, so this is where the capture-level rollup can finally see every
    // yield it needs.
    await this.rollUpCaptureStats(tx, captureId);
  }

  /**
   * The roster resolves to either a vocation (the cast vote) or a character name (heal target,
   * levelup). Mapping either onto a `character` row is this layer's job — the aggregate carries the
   * evidence, not the id. A member matching nobody is dropped rather than guessed.
   */
  private async insertMembers(
    tx: TransactionType,
    source: Capture,
    captureId: number,
    characters: ResolvedCharactersType,
  ): Promise<void> {
    const values = (source.roster?.members ?? []).flatMap((member) => {
      const characterId =
        member.vocation === undefined
          ? characters.idByName.get(member.name ?? '')
          : characters.idByVocation.get(member.vocation);

      if (characterId === undefined) {
        this.logger.warn('A capture member resolved to nobody in the party', {
          memberId: member.memberId,
          resolvedBy: member.resolvedBy,
          vocation: member.vocation,
          name: member.name,
        });

        return [];
      }

      return [
        {
          captureId,
          memberId: member.memberId,
          characterId,
          resolvedBy: member.resolvedBy as MemberResolutionType,
          voteCount: member.voteCount,
        },
      ];
    });

    if (values.length > 0) await tx.insert(captureMember).values(values);
  }

  private async insertCombatEvents(
    tx: TransactionType,
    source: Capture,
    waveIdOf: WaveIdMapType,
    characters: ResolvedCharactersType,
  ): Promise<void> {
    const monsterIdByName = await this.resolveMonsterIds(tx, source);
    // A drop here is a bug, not a fact: `report-parity.integration.test.ts` asserts every combatlog
    // entry is attributed. It used to vanish silently, which is how it could stay a bug.
    const dropped: string[] = [];

    const values = source.combatEvents.flatMap((attributed) => {
      const waveId = waveIdOf.get(attributed.wave);
      const characterId = characters.idByVocation.get(attributed.event.vocation);

      if (waveId === undefined || characterId === undefined) {
        dropped.push(attributed.event.vocation);

        return [];
      }

      return [
        toCombatEventValues(
          attributed.event,
          waveId,
          characterId,
          monsterIdByName.get(attributed.event.foeName ?? '') ?? null,
          attributed.targetName === undefined
            ? undefined
            : characters.idByName.get(attributed.targetName),
        ),
      ];
    });

    if (dropped.length > 0) {
      this.logger.warn('Combat events resolved to no wave or no character', {
        sha256: source.fileSha256,
        droppedCount: dropped.length,
        vocations: [...new Set(dropped)],
      });
    }

    for (let index = 0; index < values.length; index += COMBAT_EVENT_INSERT_CHUNK) {
      await tx.insert(combatEvent).values(values.slice(index, index + COMBAT_EVENT_INSERT_CHUNK));
    }
  }

  private async insertFxEvents(
    tx: TransactionType,
    source: Capture,
    waveIdOf: WaveIdMapType,
    characterIdByMember: Map<number, number>,
  ): Promise<void> {
    const actor = (memberId: number) => characterIdByMember.get(memberId);

    const castValues = source.casts.flatMap(({ event, wave: inWave }) => {
      const waveId = waveIdOf.get(inWave);

      return waveId === undefined ? [] : [toCastEventValues(event, waveId, actor(event.memberId))];
    });
    const tickValues = source.attackTicks.flatMap(({ event, wave: inWave }) => {
      const waveId = waveIdOf.get(inWave);

      return waveId === undefined ? [] : [toAttackTickValues(event, waveId, actor(event.memberId))];
    });
    const yieldValues = source.yields.flatMap(({ event, wave: inWave }) => {
      const waveId = waveIdOf.get(inWave);

      return waveId === undefined ? [] : [toYieldEventValues(event, waveId)];
    });
    const levelupValues = source.levelups.flatMap(({ event, wave: inWave }) => {
      const waveId = waveIdOf.get(inWave);

      return waveId === undefined
        ? []
        : [toLevelupEventValues(event, waveId, actor(event.memberId))];
    });

    await this.insertChunked(castValues, (chunk) => tx.insert(castEvent).values(chunk));
    await this.insertChunked(tickValues, (chunk) => tx.insert(attackTick).values(chunk));
    await this.insertChunked(yieldValues, (chunk) => tx.insert(yieldEvent).values(chunk));
    await this.insertChunked(levelupValues, (chunk) => tx.insert(levelupEvent).values(chunk));
  }

  /**
   * Every character, keyed the two ways the aggregate can name one. The party is simply every
   * `character` row — one lookup, because doing it per event would be 34,000 queries.
   */
  private async resolveCharacters(tx: TransactionType): Promise<ResolvedCharactersType> {
    const rows = await tx
      .select({ id: character.id, name: character.name, vocation: character.vocation })
      .from(character);

    return {
      idByVocation: new Map(rows.map((row) => [row.vocation as string, row.id])),
      idByName: new Map(rows.map((row) => [row.name, row.id])),
    };
  }

  /** The roster as it was just written, so the `fx` tables attribute to the same characters. */
  private async characterIdsByMember(
    tx: TransactionType,
    captureId: number,
  ): Promise<Map<number, number>> {
    const rows = await tx
      .select({ memberId: captureMember.memberId, characterId: captureMember.characterId })
      .from(captureMember)
      .where(eq(captureMember.captureId, captureId));

    return new Map(rows.map((row) => [row.memberId, row.characterId]));
  }

  /**
   * Materializes `capture_stat` from `wave_stat`, in the transaction that writes the `fx` events.
   *
   * It reads `wave_stat` and never `combat_event` — one aggregation path, so the two tables cannot
   * disagree. It runs here rather than beside the `wave_stat` rollup because `xp` and `gold` come
   * from `yield_event`, which does not exist until the `fx` rows are written; this is the last
   * write of the load, so the capture becomes readable only once every number is in place.
   *
   * The three segments are a cross join, not a filter: a capture with no boss wave still gets
   * zeroed `boss` rows, so the report screen renders an empty column instead of branching on the
   * absence of rows.
   */
  private async rollUpCaptureStats(tx: TransactionType, captureId: number): Promise<void> {
    await tx.execute(sql`
      WITH seg AS (
        SELECT s.segment FROM (VALUES ('boss'), ('trash'), ('all')) AS s(segment)
      ),
      wave_seg AS (
        SELECT
          w.id AS wave_id,
          CASE WHEN w.is_boss THEN 'boss' ELSE 'trash' END AS segment,
          -- A wave the recording cut off has no end and contributes no time, rather than an
          -- invented one. Wave spans are summed, so idle time between waves never inflates a rate.
          CASE
            WHEN w.ended_at IS NULL THEN 0
            ELSE (EXTRACT(EPOCH FROM (w.ended_at - w.started_at)) * 1000)::integer
          END AS duration_ms
        FROM ${wave} w
        WHERE w.capture_id = ${captureId}::bigint
      ),
      grain AS (
        SELECT DISTINCT ws.character_id, ws.element
        FROM ${waveStat} ws
        INNER JOIN wave_seg v ON v.wave_id = ws.wave_id
      ),
      character_rows AS (
        SELECT
          g.character_id,
          g.element,
          s.segment,
          COALESCE(SUM(ws.damage), 0)::integer AS damage,
          COALESCE(SUM(ws.hits), 0)::integer AS hits,
          COALESCE(SUM(ws.crits), 0)::integer AS crits,
          COALESCE(SUM(ws.kills), 0)::integer AS kills,
          COALESCE(SUM(ws.healing_done), 0)::integer AS healing_done,
          COALESCE(SUM(ws.healing_received), 0)::integer AS healing_received,
          COALESCE(SUM(ws.damage_taken), 0)::integer AS damage_taken,
          COALESCE(SUM(ws.mana_restored), 0)::integer AS mana_restored,
          COALESCE(SUM(ws.mana_drained), 0)::integer AS mana_drained
        FROM grain g
        CROSS JOIN seg s
        LEFT JOIN wave_seg v ON s.segment = 'all' OR v.segment = s.segment
        LEFT JOIN ${waveStat} ws
          ON ws.wave_id = v.wave_id
         AND ws.character_id = g.character_id
         AND ws.element IS NOT DISTINCT FROM g.element
        GROUP BY g.character_id, g.element, s.segment
      ),
      party_rows AS (
        SELECT s.segment, COALESCE(SUM(v.duration_ms), 0)::integer AS duration_ms
        FROM seg s
        LEFT JOIN wave_seg v ON s.segment = 'all' OR v.segment = s.segment
        GROUP BY s.segment
      ),
      party_yields AS (
        SELECT
          s.segment,
          COALESCE(SUM(ye.amount) FILTER (WHERE ye.kind = 'xp'), 0)::integer AS xp,
          COALESCE(SUM(ye.amount) FILTER (WHERE ye.kind = 'gold'), 0)::integer AS gold
        FROM seg s
        LEFT JOIN wave_seg v ON s.segment = 'all' OR v.segment = s.segment
        LEFT JOIN ${yieldEvent} ye ON ye.wave_id = v.wave_id
        GROUP BY s.segment
      )
      INSERT INTO ${captureStat} (
        capture_id, character_id, element, segment,
        damage, hits, crits, kills, healing_done, healing_received, damage_taken,
        mana_restored, mana_drained, duration_ms, xp, gold
      )
      SELECT
        ${captureId}::bigint, c.character_id, c.element, c.segment::"CaptureSegment",
        c.damage, c.hits, c.crits, c.kills, c.healing_done, c.healing_received, c.damage_taken,
        c.mana_restored, c.mana_drained, 0, 0, 0
      FROM character_rows c
      UNION ALL
      SELECT
        ${captureId}::bigint, NULL, NULL::"Element", p.segment::"CaptureSegment",
        0, 0, 0, 0, 0, 0, 0,
        0, 0, p.duration_ms, y.xp, y.gold
      FROM party_rows p
      INNER JOIN party_yields y ON y.segment = p.segment
    `);
  }

  /**
   * Materializes `wave_stat` for a capture from the `combat_event` rows just written, in the same
   * transaction as the write.
   *
   * One set-based statement, never a pass in TypeScript: the input is ~34k rows and the output is
   * a few thousand, so the aggregation belongs where the rows already are.
   *
   * Two grains are unioned rather than joined. The **actor** branch groups by the acting character
   * and keeps `element`; the **beneficiary** branch groups `healOther` by `target_character_id`
   * with a null element, because `healing_received` is the one measure that is not keyed on the
   * actor. The outer `GROUP BY` merges them onto the `element IS NULL` row — Postgres groups nulls
   * together, which is the same rule the `NULLS NOT DISTINCT` constraint enforces.
   *
   * Every count is cast to `integer`: `COUNT`/`SUM` widen to `bigint`/`numeric`, and an implicit
   * assignment cast is not something to leave to chance in a statement this long-lived.
   */
  private async rollUpWaveStats(tx: TransactionType, captureId: number): Promise<void> {
    await tx.execute(sql`
      INSERT INTO ${waveStat} (
        wave_id, character_id, element,
        damage, hits, crits, kills,
        healing_done, healing_received, damage_taken, mana_restored, mana_drained
      )
      SELECT
        wave_id, character_id, element,
        SUM(damage)::integer, SUM(hits)::integer, SUM(crits)::integer, SUM(kills)::integer,
        SUM(healing_done)::integer, SUM(healing_received)::integer, SUM(damage_taken)::integer,
        SUM(mana_restored)::integer, SUM(mana_drained)::integer
      FROM (
        SELECT
          ce.wave_id AS wave_id,
          ce.character_id AS character_id,
          ce.element AS element,
          COALESCE(SUM(ce.amount) FILTER (WHERE ce.kind = 'dealt'), 0) AS damage,
          COUNT(*) FILTER (WHERE ce.kind = 'dealt') AS hits,
          COUNT(*) FILTER (WHERE ce.kind = 'dealt' AND ce.crit) AS crits,
          COUNT(*) FILTER (WHERE ce.kind = 'dealt' AND ce.killed) AS kills,
          COALESCE(SUM(ce.amount) FILTER (WHERE ce.kind IN ('healOther', 'healSelf')), 0)
            AS healing_done,
          0 AS healing_received,
          COALESCE(SUM(ce.hp) FILTER (WHERE ce.kind = 'taken'), 0) AS damage_taken,
          COALESCE(SUM(ce.mana) FILTER (WHERE ce.kind = 'potion'), 0) AS mana_restored,
          COALESCE(SUM(ce.mana) FILTER (WHERE ce.kind = 'taken'), 0) AS mana_drained
        FROM ${combatEvent} ce
        INNER JOIN ${wave} w ON w.id = ce.wave_id
        WHERE w.capture_id = ${captureId} AND ce.character_id IS NOT NULL
        GROUP BY ce.wave_id, ce.character_id, ce.element
        UNION ALL
        SELECT
          ce.wave_id AS wave_id,
          ce.target_character_id AS character_id,
          NULL::"Element" AS element,
          0 AS damage,
          0 AS hits,
          0 AS crits,
          0 AS kills,
          0 AS healing_done,
          COALESCE(SUM(ce.amount), 0) AS healing_received,
          0 AS damage_taken,
          0 AS mana_restored,
          0 AS mana_drained
        FROM ${combatEvent} ce
        INNER JOIN ${wave} w ON w.id = ce.wave_id
        WHERE w.capture_id = ${captureId}
          AND ce.kind = 'healOther'
          AND ce.target_character_id IS NOT NULL
        GROUP BY ce.wave_id, ce.target_character_id
      ) AS merged
      GROUP BY wave_id, character_id, element
    `);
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
    source: Capture,
  ): Promise<Map<string, number>> {
    const names = [...new Set(source.combatEvents.flatMap((each) => each.event.foeName ?? []))];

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
   * The `hunt` row the capture belongs to, by game key first and by display name second — the game
   * key comes from the `joined` frame, the name from the wave announcements, and a window opened
   * mid-session only has the latter.
   *
   * A hunt that resolves to nothing is now a rejected load, not a null FK: a silent null is what let
   * a whole release of hunt-less captures ship (roadmap 21).
   */
  private async resolveHuntId(
    tx: TransactionType,
    gameKey: string | undefined,
    name: string | undefined,
  ): Promise<number> {
    if (gameKey !== undefined) {
      const byKey = await this.huntIdWhere(tx, eq(hunt.gameKey, gameKey));

      if (byKey !== undefined) return byKey;

      this.logger.warn('Capture names a hunt with no reference row', { gameKey });
    }

    if (name !== undefined) {
      // Two rows can share a name — `hunt.name` is not uniquely constrained — and picking one of
      // them would attribute the capture to a coin flip.
      const byName = await this.huntIdWhere(tx, eq(hunt.name, name));

      if (byName !== undefined) return byName;

      this.logger.warn('Capture names a hunt whose name matches no single reference row', { name });
    }

    throw new BadRequestException(
      `Capture resolves no hunt from game key ${gameKey ?? 'none'} or name ${name ?? 'none'}`,
    );
  }

  /** The one `hunt` id matching a condition, or undefined for no match *and* for an ambiguous one. */
  private async huntIdWhere(tx: TransactionType, where: SQL): Promise<number | undefined> {
    const rows = await tx.select({ id: hunt.id }).from(hunt).where(where).limit(2);

    return rows.length === 1 ? rows[0]?.id : undefined;
  }

  private rethrow(error: unknown, message: string, context: Record<string, unknown>): Error {
    if (error instanceof HttpException) return error;

    this.logger.error(message, { ...context, error });
    return new InternalServerErrorException(message);
  }
}
