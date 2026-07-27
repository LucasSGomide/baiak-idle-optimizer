import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { asc, eq } from 'drizzle-orm';

import { capture, wave } from '../../config/database/schemas/capture.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import type { EnvironmentConfig } from '../../config/environment.config';
import { DATABASE } from '../../config/modules/database.module';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureStorage } from '../../infrastructure/storage/capture.local.storage';
import { CAPTURE_STORAGE } from '../storage/capture.storage';
import {
  mockJoinedFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockSharedFxFrames,
  MOCK_CAPTURE_START_MS,
} from './capture-frame.mock';
import { LoadCaptureUseCase } from './load-capture.use-case';

/**
 * Two full cycles of ten waves, so the suite covers the `w` reset that `cycle` exists to
 * disambiguate — 20 announcements whose wave numbers repeat exactly once.
 */
const CYCLES = 2;
const WAVES_PER_CYCLE = 10;

function fixtureLines(): string[] {
  const lines = [mockJoinedFrame({ at: MOCK_CAPTURE_START_MS })];

  for (let cycle = 0; cycle < CYCLES; cycle += 1) {
    for (let waveNo = 1; waveNo <= WAVES_PER_CYCLE; waveNo += 1) {
      const at = MOCK_CAPTURE_START_MS + (cycle * WAVES_PER_CYCLE + waveNo - 1) * 14_000;

      lines.push(mockLogWaveFrame({ w: waveNo, boss: waveNo === WAVES_PER_CYCLE, at }));
      lines.push(...mockSharedFxFrames(at + 1_000));

      if (waveNo === WAVES_PER_CYCLE) lines.push(mockLogTextFrame({ at: at + 2_000 }));
    }
  }

  // A truncated tail, which is how a killed recording really ends.
  lines.push('{"kind":"msg","socket":1,"type":"fx","payl');

  return lines;
}

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'capture-load-'));
  const mockSourcePath = join(workspace, 'capture.ndjson');

  await writeFile(mockSourcePath, `${fixtureLines().join('\n')}\n`, 'utf8');

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      { provide: CAPTURE_STORAGE, useClass: LocalCaptureStorage },
      { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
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

      const { captureId } = await sut.execute(mockSourcePath);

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

      const { captureId } = await sut.execute(mockSourcePath);

      const rows = await db.select().from(wave).where(eq(wave.captureId, captureId));

      expect(new Set(rows.map((row) => row.cycle))).toEqual(new Set([1, 2]));
      expect(rows.filter((row) => row.waveNo === 1)).toHaveLength(CYCLES);
      // The stage boss is wave 10 of 10, once per cycle.
      expect(rows.filter((row) => row.isBoss)).toHaveLength(CYCLES);
    });

    it('should leave exactly one capture row when the same file is loaded twice', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const first = await sut.execute(mockSourcePath);
      const second = await sut.execute(mockSourcePath);

      expect(second).toEqual({
        captureId: first.captureId,
        waveCount: 0,
        skippedLines: 0,
        alreadyLoaded: true,
      });
      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(CYCLES * WAVES_PER_CYCLE);
    });

    it('should record the stored file path and the hunt key from the joined frame', async () => {
      const { sut, db, mockSourcePath } = await makeSut();
      await seedGameSnapshotFactory(db);

      const { captureId } = await sut.execute(mockSourcePath);

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.fileSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(row.filePath).toContain(`${row.fileSha256}.ndjson`);
      // `glooth-cave` has no seeded hunt row here, so the FK stays null without failing the load.
      expect(row.huntId).toBeNull();
    });
  });
});
