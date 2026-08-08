import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { asc, eq, sql } from 'drizzle-orm';

import {
  attackTick,
  capture,
  captureStat,
  combatEvent,
  wave,
} from '../../config/database/schemas/capture.schema';
import { character, characterSnapshot } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { seedMissileAbilities } from '../../config/database/seeders/missile-ability.seeder';
import type { ReferenceSources } from '../../config/database/seeders/reference-source.type';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { seedHuntFactory } from '../../config/database/schemas/hunt.schema.integration.mock';
import { firstRow, IntegrationTestSetup } from '../../config/database/integration-test.setup';
import type { EnvironmentConfig } from '../../config/environment.config';
import { DATABASE } from '../../config/modules/database.module';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCaptureDao } from '../../infrastructure/dao/capture.drizzle.dao';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleMissileAbilityDao } from '../../infrastructure/dao/missile-ability.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureAdapter } from '../../infrastructure/adapter/capture.local.adapter';
import { CAPTURE_DAO } from '../dao/capture.dao';
import { CHARACTER_DAO } from '../dao/character.dao';
import { MISSILE_ABILITY_DAO } from '../dao/missile-ability.dao';
import { CAPTURE_PORT } from '../port/capture.port';
import {
  attributedHuntFixtureLines,
  bossRunFixtureLines,
  huntFixtureLines,
  BOSS_ATTACK_TICK_COUNT,
  BOSS_COMBAT_ENTRY_COUNT,
} from './capture-window.integration.mock';
import { LoadCaptureUseCase } from './load-capture.use-case';
import { ReloadCaptureUseCase } from './reload-capture.use-case';

const MOCK_WINDOW_UUID = '5b8f2c14-0d3a-4e77-9a61-2c4d8e0f7b13';

/**
 * The load and the re-load share one storage root on purpose: the re-load's input is the file the
 * load content-addressed, and pointing them at different roots would prove nothing.
 */
async function makeSut(props?: { lines?: string[] }) {
  const harness = await IntegrationTestSetup.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'capture-reload-'));
  const mockStorageRoot = join(workspace, 'stored');
  const mockTempRoot = join(workspace, 'temp');

  await mkdir(mockTempRoot, { recursive: true });
  await writeFile(
    join(mockTempRoot, `${MOCK_WINDOW_UUID}.ndjson`),
    `${(props?.lines ?? huntFixtureLines()).join('\n')}\n`,
    'utf8',
  );

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      ReloadCaptureUseCase,
      { provide: CAPTURE_PORT, useClass: LocalCaptureAdapter },
      { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
      { provide: CAPTURE_DAO, useClass: DrizzleCaptureDao },
      { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
      { provide: MISSILE_ABILITY_DAO, useClass: DrizzleMissileAbilityDao },
      { provide: DATABASE, useValue: harness.db },
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: mockStorageRoot,
          CAPTURE_TEMP_ROOT: mockTempRoot,
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  return {
    sut: module.get(ReloadCaptureUseCase),
    load: module.get(LoadCaptureUseCase),
    harness,
    db: harness.db,
    mockStorageRoot,
    mockWindowUuid: MOCK_WINDOW_UUID,
  };
}

type DbType = Awaited<ReturnType<typeof makeSut>>['db'];

async function seedWorld(db: DbType) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  await seedHuntFactory(db, seedSnapshotId);
  await seedMissileAbilities({ db, sources: {} as ReferenceSources, snapshotId: seedSnapshotId });

  await db
    .insert(character)
    .values({ gameId: 'any-game-id', name: 'Finório', vocation: Vocation.PALADIN });

  return seedSnapshotId;
}

/** A snapshot to link the capture to, so the test can prove the link survives a re-load. */
async function seedSnapshotLink(db: DbType, gameSnapshotId: number, captureId: number) {
  const characterRow = firstRow(await db.select({ id: character.id }).from(character));
  const snapshot = firstRow(
    await db
      .insert(characterSnapshot)
      .values({
        characterId: characterRow.id,
        gameSnapshotId,
        capturedAt: new Date('2025-12-31T00:00:00.000Z'),
        lastSeenAt: new Date('2025-12-31T00:00:00.000Z'),
        buildHash: 'any-build-hash',
        level: 180,
      })
      .returning({ id: characterSnapshot.id }),
  );

  await db
    .update(capture)
    .set({ startSnapshotId: snapshot.id, endSnapshotId: snapshot.id, name: 'respec A' })
    .where(eq(capture.id, captureId));

  return snapshot.id;
}

async function captureRow(db: DbType, captureId: number) {
  return firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
}

describe('ReloadCaptureUseCase (integration)', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('execute', () => {
    it('should keep the capture id, name and both snapshot links untouched', async () => {
      const { sut, load, db, mockWindowUuid } = await makeSut();
      const gameSnapshotId = await seedWorld(db);

      const loaded = await load.execute(mockWindowUuid);
      const captureId = loaded.captureId ?? 0;
      const snapshotId = await seedSnapshotLink(db, gameSnapshotId, captureId);
      const before = await captureRow(db, captureId);

      const result = await sut.execute(captureId);

      const after = await captureRow(db, captureId);
      expect(result.captureId).toBe(captureId);
      expect(after.id).toBe(before.id);
      expect(after.name).toBe('respec A');
      expect(after.startSnapshotId).toBe(snapshotId);
      expect(after.endSnapshotId).toBe(snapshotId);
      expect(after.fileSha256).toBe(before.fileSha256);
    });

    /**
     * A re-load re-derives everything the loader computes, so it re-runs attribution too. One row
     * per event, and the same verdict on each — a re-loaded capture that attributed differently
     * from a freshly loaded one would make the column unusable.
     */
    it('should re-derive the same attribution rather than duplicating or clearing it', async () => {
      const { sut, load, db, mockWindowUuid } = await makeSut({
        lines: attributedHuntFixtureLines(),
      });
      await seedWorld(db);

      const captureId = (await load.execute(mockWindowUuid)).captureId ?? 0;
      const attributionOf = async () =>
        (
          await db.select().from(combatEvent).orderBy(asc(combatEvent.at), asc(combatEvent.amount))
        ).map((row) => [row.sourceKind, row.abilityId, row.foeInstanceId]);
      const before = await attributionOf();

      await sut.execute(captureId);

      const after = await attributionOf();
      expect(before.filter(([kind]) => kind !== null).length).toBeGreaterThan(0);
      expect(after).toEqual(before);
    });

    it('should replace the derived rows rather than appending to them', async () => {
      const { sut, load, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = (await load.execute(mockWindowUuid)).captureId ?? 0;

      const first = await sut.execute(captureId);
      const firstRows = {
        waves: (await db.select().from(wave).where(eq(wave.captureId, captureId))).length,
        events: (await db.select().from(combatEvent)).length,
        ticks: (await db.select().from(attackTick)).length,
        stats: (await db.select().from(captureStat).where(eq(captureStat.captureId, captureId)))
          .length,
      };

      const second = await sut.execute(captureId);

      expect(second.waveCount).toBe(first.waveCount);
      expect(second.combatEventCount).toBe(first.combatEventCount);
      expect(await db.select().from(wave).where(eq(wave.captureId, captureId))).toHaveLength(
        firstRows.waves,
      );
      expect(await db.select().from(combatEvent)).toHaveLength(firstRows.events);
      expect(await db.select().from(attackTick)).toHaveLength(firstRows.ticks);
      expect(
        await db.select().from(captureStat).where(eq(captureStat.captureId, captureId)),
      ).toHaveLength(firstRows.stats);
    });

    /**
     * `capture_stat` and `wave_stat` are materialized at ingest so no report ever re-aggregates
     * `combat_event`. A re-load that rebuilt the events but not the rollups would leave the report
     * and the events disagreeing — the one thing that table pair exists to prevent.
     */
    it('should rebuild the rollups from the events it just wrote', async () => {
      const { sut, load, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = (await load.execute(mockWindowUuid)).captureId ?? 0;
      // A rollup that is wrong before the re-load: if the re-load left it alone, this survives.
      await db
        .update(captureStat)
        .set({ damage: 999_999 })
        .where(eq(captureStat.captureId, captureId));

      await sut.execute(captureId);

      const dealt = await db.execute(sql`
        SELECT COALESCE(SUM(ce.amount), 0)::integer AS total
        FROM ${combatEvent} ce
        INNER JOIN ${wave} w ON w.id = ce.wave_id
        WHERE w.capture_id = ${captureId} AND ce.kind = 'dealt'
      `);
      const allSegment = await db
        .select({ damage: captureStat.damage })
        .from(captureStat)
        .where(eq(captureStat.captureId, captureId));

      const summed = allSegment.reduce((sum, row) => sum + row.damage, 0);
      // Three segments — boss, trash and all — so the capture's damage is counted twice over: once
      // in its own segment and once in `all`.
      expect(summed).toBe(Number(dealt.rows[0]?.['total']) * 2);
    });

    /**
     * Captures 68–71 exactly: stored as a `Cobras` hunt because the announcement that named it
     * arrived once the boss was already dead.
     */
    it('should flip a wrongly-stored hunt to a boss run and null its hunt', async () => {
      const { sut, load, db, mockWindowUuid } = await makeSut({ lines: bossRunFixtureLines() });
      await seedWorld(db);

      const captureId = (await load.execute(mockWindowUuid)).captureId ?? 0;
      // Rewound to how the row looked before roadmap 50: a hunt, attributed to the hunt the player
      // was returned to, with every hit on the boss dropped.
      const huntRow = firstRow(await db.select({ id: hunt.id }).from(hunt));
      await db
        .update(capture)
        .set({ kind: CaptureKind.HUNT, huntId: huntRow.id })
        .where(eq(capture.id, captureId));
      await db.delete(wave).where(eq(wave.captureId, captureId));

      const result = await sut.execute(captureId);

      const row = await captureRow(db, captureId);
      expect(row.kind).toBe(CaptureKind.BOSS_RUN);
      expect(row.huntId).toBeNull();
      expect(result.droppedEvents).toBe(0);
      expect(result.combatEventCount).toBe(BOSS_COMBAT_ENTRY_COUNT);
      expect(result.attackTickCount).toBe(BOSS_ATTACK_TICK_COUNT);
    });

    /**
     * The second re-load is the one that reads a stored synthetic phase back — `cycle = 0`, which
     * `Wave.create` rejects. The first re-load never does: the capture is still a hunt at that
     * point. Every earlier test here stopped one call short of the failure.
     */
    it('should re-load a capture that is already a boss run', async () => {
      const { sut, load, db, mockWindowUuid } = await makeSut({ lines: bossRunFixtureLines() });
      await seedWorld(db);

      const captureId = (await load.execute(mockWindowUuid)).captureId ?? 0;
      await sut.execute(captureId);

      const second = await sut.execute(captureId);

      expect(second.combatEventCount).toBe(BOSS_COMBAT_ENTRY_COUNT);
      expect(second.attackTickCount).toBe(BOSS_ATTACK_TICK_COUNT);
      expect(second.droppedEvents).toBe(0);
      expect((await captureRow(db, captureId)).kind).toBe(CaptureKind.BOSS_RUN);
    });

    it('should refuse a capture id nothing carries', async () => {
      const { sut, db } = await makeSut();
      await seedWorld(db);

      await expect(sut.execute(4_242)).rejects.toBeInstanceOf(NotFoundException);
    });

    /**
     * The file is the only input a re-load has. Losing it must cost nothing: the capture keeps
     * every row it already had, and the operator is told which file is gone.
     */
    it('should leave every row untouched when the stored file is gone', async () => {
      const { sut, load, db, mockStorageRoot, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = (await load.execute(mockWindowUuid)).captureId ?? 0;
      const before = await captureRow(db, captureId);
      const eventsBefore = (await db.select().from(combatEvent)).length;
      await rm(join(mockStorageRoot, `${before.fileSha256}.ndjson`));

      await expect(sut.execute(captureId)).rejects.toBeInstanceOf(NotFoundException);

      expect(await captureRow(db, captureId)).toEqual(before);
      expect(await db.select().from(combatEvent)).toHaveLength(eventsBefore);
      expect(await db.select().from(wave).where(eq(wave.captureId, captureId))).not.toHaveLength(0);
    });
  });
});
