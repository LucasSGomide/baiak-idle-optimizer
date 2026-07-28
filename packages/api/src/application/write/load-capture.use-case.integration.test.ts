import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { asc, eq, inArray } from 'drizzle-orm';

import { capture, combatEvent, wave, waveStat } from '../../config/database/schemas/capture.schema';
import { character, characterSnapshot } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import type { LoadCaptureResultType } from './load-capture.use-case';
import type { EnvironmentConfig } from '../../config/environment.config';
import { DATABASE } from '../../config/modules/database.module';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureStorage } from '../../infrastructure/storage/capture.local.storage';
import { CHARACTER_DAO } from '../dao/character.dao';
import { CAPTURE_STORAGE } from '../storage/capture.storage';
import {
  mockCombatlogFrame,
  mockJoinedFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockSharedFxFrames,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from './capture-frame.mock';
import { LoadCaptureUseCase } from './load-capture.use-case';
import { SnapshotLinkingService } from './snapshot-linking.service';

/**
 * Two full cycles of ten waves, so the suite covers the `w` reset that `cycle` exists to
 * disambiguate — 20 announcements whose wave numbers repeat exactly once.
 */
const CYCLES = 2;
const WAVES_PER_CYCLE = 10;

/** A fresh load always writes a capture; `captureId` is only absent on the already-loaded path. */
function loadedId(result: LoadCaptureResultType): number {
  if (result.captureId === undefined) {
    throw new Error('Expected a fresh load to have written a capture');
  }

  return result.captureId;
}

function fixtureLines(combatEntries?: Record<string, unknown>[]): string[] {
  const lines = [mockJoinedFrame({ at: MOCK_CAPTURE_START_MS })];

  for (let cycle = 0; cycle < CYCLES; cycle += 1) {
    for (let waveNo = 1; waveNo <= WAVES_PER_CYCLE; waveNo += 1) {
      const at = MOCK_CAPTURE_START_MS + (cycle * WAVES_PER_CYCLE + waveNo - 1) * 14_000;

      lines.push(mockLogWaveFrame({ w: waveNo, boss: waveNo === WAVES_PER_CYCLE, at }));
      lines.push(...mockSharedFxFrames(at + 1_000));
      lines.push(
        mockCombatlogFrame(
          combatEntries ?? [MOCK_COMBATLOG_ENTRIES.dealt, MOCK_COMBATLOG_ENTRIES.taken],
          at + 2_000,
        ),
      );

      if (waveNo === WAVES_PER_CYCLE) lines.push(mockLogTextFrame({ at: at + 3_000 }));
    }
  }

  // A truncated tail, which is how a killed recording really ends.
  lines.push('{"kind":"msg","socket":1,"type":"fx","payl');

  return lines;
}

async function makeSut(props?: { combatEntries?: Record<string, unknown>[] }) {
  const harness = await IntegrationTestHarness.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'capture-load-'));
  const mockSourcePath = join(workspace, 'capture.ndjson');

  await writeFile(mockSourcePath, `${fixtureLines(props?.combatEntries).join('\n')}\n`, 'utf8');

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      SnapshotLinkingService,
      { provide: CAPTURE_STORAGE, useClass: LocalCaptureStorage },
      { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
      { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
      { provide: DATABASE, useValue: harness.db },
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: join(workspace, 'stored'),
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  return {
    sut: module.get(LoadCaptureUseCase),
    harness,
    db: harness.db,
    mockSourcePath,
  };
}

/** The party the fixture's `combatlog` entries name — a paladin dealing and taking damage. */
async function seedParty(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const row = firstRow(
    await db
      .insert(character)
      .values({ gameId: 'any-game-id', name: 'Finório', vocation: Vocation.PALADIN })
      .returning({ id: character.id }),
  );

  return row.id;
}

/** A second party member, so a heal has both a healer and a beneficiary to resolve onto. */
async function seedPartyMember(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  props: { name: string; vocation: Vocation },
) {
  const row = firstRow(
    await db
      .insert(character)
      .values({ gameId: `any-game-id-${props.name}`, name: props.name, vocation: props.vocation })
      .returning({ id: character.id }),
  );

  return row.id;
}

async function seedSnapshot(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  props: { characterId: number; gameSnapshotId: number; capturedAt: Date; buildHash: string },
) {
  const row = firstRow(
    await db
      .insert(characterSnapshot)
      .values({ ...props, level: 180 })
      .returning({ id: characterSnapshot.id }),
  );

  return row.id;
}

describe('LoadCaptureUseCase (integration)', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('execute', () => {
    it('should write one capture row and one wave row per announcement', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const result = await sut.execute(mockSourcePath);

      expect(result.alreadyLoaded).toBe(false);
      expect(result.waveCount).toBe(CYCLES * WAVES_PER_CYCLE);
      // Only the truncated tail was unusable.
      expect(result.skippedLines).toBe(1);

      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(CYCLES * WAVES_PER_CYCLE);
    });

    it('should bound each wave by the next announcement and leave the last one open', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const rows = await db
        .select()
        .from(wave)
        .where(eq(wave.captureId, captureId))
        .orderBy(asc(wave.cycle), asc(wave.waveNo));

      expect(firstRow(rows).startedAt).toEqual(new Date(MOCK_CAPTURE_START_MS));
      expect(firstRow(rows).endedAt).toEqual(new Date(MOCK_CAPTURE_START_MS + 14_000));
      expect(rows.at(-1)?.endedAt).toBeNull();
    });

    it('should number the cycles so a repeated wave number does not collide', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const rows = await db.select().from(wave).where(eq(wave.captureId, captureId));

      expect(new Set(rows.map((row) => row.cycle))).toEqual(new Set([1, 2]));
      expect(rows.filter((row) => row.waveNo === 1)).toHaveLength(CYCLES);
      // The stage boss is wave 10 of 10, once per cycle.
      expect(rows.filter((row) => row.isBoss)).toHaveLength(CYCLES);
    });

    it('should leave exactly one capture row when the same file is loaded twice', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      await sut.execute(mockSourcePath);
      const second = await sut.execute(mockSourcePath);

      expect(second).toEqual({
        // The re-load short-circuits on the aggregate, which carries no surrogate id.
        captureId: undefined,
        waveCount: 0,
        combatEventCount: 0,
        castCount: 0,
        attackTickCount: 0,
        yieldCount: 0,
        levelupCount: 0,
        memberCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        alreadyLoaded: true,
      });
      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(CYCLES * WAVES_PER_CYCLE);
    });

    it('should persist every combat entry on the wave that was live at its timestamp', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);
      await seedParty(db);

      const result = await sut.execute(mockSourcePath);

      // Two entries per wave, every one of them resolvable to the seeded paladin.
      expect(result.combatEventCount).toBe(CYCLES * WAVES_PER_CYCLE * 2);
      expect(result.droppedEvents).toBe(0);

      const waveIds = new Set((await db.select({ id: wave.id }).from(wave)).map((row) => row.id));
      const rows = await db.select().from(combatEvent);
      expect(rows).toHaveLength(CYCLES * WAVES_PER_CYCLE * 2);
      expect(rows.every((row) => waveIds.has(row.waveId))).toBe(true);
    });

    it('should drop combat entries rather than fail when no character matches their vocation', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const result = await sut.execute(mockSourcePath);

      expect(result.combatEventCount).toBe(0);
      expect(result.droppedEvents).toBe(CYCLES * WAVES_PER_CYCLE * 2);
      // The capture itself still loaded — the waves are worth keeping.
      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(CYCLES * WAVES_PER_CYCLE);
    });

    it('should link the snapshots bracketing the capture and read as homogeneous', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const characterId = await seedParty(db);
      const before = await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS - 60_000),
        buildHash: 'a'.repeat(64),
      });
      const after = await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS + 10_000_000),
        buildHash: 'a'.repeat(64),
      });

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.startSnapshotId).toBe(before);
      expect(row.endSnapshotId).toBe(after);
      expect(row.isHeterogeneous).toBe(false);
      expect(row.heterogeneityReason).toBeNull();
    });

    it('should stay one row and flag a build change when the bracketing hashes differ', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const characterId = await seedParty(db);
      await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS - 60_000),
        buildHash: 'a'.repeat(64),
      });
      await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS + 10_000_000),
        buildHash: 'b'.repeat(64),
      });

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const rows = await db.select().from(capture);
      // Flag, do not split — one capture row, carrying the reason.
      expect(rows).toHaveLength(1);
      expect(firstRow(rows)).toEqual(
        expect.objectContaining({
          id: captureId,
          isHeterogeneous: true,
          heterogeneityReason: 'build_change',
        }),
      );
    });

    it('should load with a null start snapshot when none precedes the capture', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const characterId = await seedParty(db);
      await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS + 10_000_000),
        buildHash: 'a'.repeat(64),
      });

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.startSnapshotId).toBeNull();
      expect(row.endSnapshotId).not.toBeNull();
    });

    it('should resolve a heal target onto the healed party member', async () => {
      const druidHeal = { ...MOCK_COMBATLOG_ENTRIES.healOther, target: 'Finório' };
      const { sut, db, mockSourcePath } = await makeSut({ combatEntries: [druidHeal] });
      await seedGameSnapshotFactory(db);
      const paladinId = await seedParty(db);
      const druidId = await seedPartyMember(db, { name: 'Nihilus', vocation: Vocation.DRUID });

      await sut.execute(mockSourcePath);

      const rows = await db.select().from(combatEvent);
      expect(rows).toHaveLength(CYCLES * WAVES_PER_CYCLE);
      // The actor is the healer, the target is the beneficiary — the two are different columns
      // because `healing_received` cannot be derived from the actor alone.
      expect(rows.every((row) => row.characterId === druidId)).toBe(true);
      expect(rows.every((row) => row.targetCharacterId === paladinId)).toBe(true);
    });

    it('should leave the heal target null when the healed name is in no party', async () => {
      const strangerHeal = { ...MOCK_COMBATLOG_ENTRIES.healOther, target: 'Someone Else' };
      const { sut, db, mockSourcePath } = await makeSut({ combatEntries: [strangerHeal] });
      await seedGameSnapshotFactory(db);
      await seedParty(db);
      await seedPartyMember(db, { name: 'Nihilus', vocation: Vocation.DRUID });

      const result = await sut.execute(mockSourcePath);

      const rows = await db.select().from(combatEvent);
      // Counted, never guessed: the heal still happened and is still the healer's, so it is not a
      // dropped event — only its beneficiary is unknown.
      expect(rows).toHaveLength(CYCLES * WAVES_PER_CYCLE);
      expect(result.droppedEvents).toBe(0);
      expect(rows.every((row) => row.targetCharacterId === null)).toBe(true);
    });

    it('should materialize wave_stat in the same load, matching the events it wrote', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);
      const paladinId = await seedParty(db);

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const waveIds = (
        await db.select({ id: wave.id }).from(wave).where(eq(wave.captureId, captureId))
      ).map((row) => row.id);
      const rows = await db.select().from(waveStat).where(inArray(waveStat.waveId, waveIds));

      // Each wave carries one `dealt` (holy) and one `taken` (physical) from the same paladin.
      expect(rows).toHaveLength(CYCLES * WAVES_PER_CYCLE * 2);
      expect(rows.every((row) => row.characterId === paladinId)).toBe(true);
      expect(rows.filter((row) => row.element === 'holy')).toEqual(
        expect.arrayContaining([expect.objectContaining({ damage: 247, hits: 1 })]),
      );
      expect(rows.filter((row) => row.element === 'physical')).toEqual(
        expect.arrayContaining([expect.objectContaining({ damage: 0, damageTaken: 349 })]),
      );
    });

    it('should record the stored file path and the hunt key from the joined frame', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const captureId = loadedId(await sut.execute(mockSourcePath));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.fileSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(row.filePath).toContain(`${row.fileSha256}.ndjson`);
      // `glooth-cave` has no seeded hunt row here, so the FK stays null without failing the load.
      expect(row.huntId).toBeNull();
    });
  });
});
