import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { databaseSchema } from '../../config/database/database.schema';
import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { DrizzleCaptureReportDao } from './capture-report.drizzle.dao';
import { seedCaptureStatFactory } from './capture-report.drizzle.dao.integration.mock';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from './capture.drizzle.dao.integration.mock';

const CAPTURE_START = new Date('2026-01-01T00:00:00.000Z');

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleCaptureReportDao(harness.db), harness, db: harness.db };
}

/** One capture, two characters, boss and trash both populated — the shape the screen renders. */
async function seedReport(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, 'Glooth Bandit');
  const { seedCharacterId: paladinId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: 'Finorio',
    vocation: 'paladin',
    snapshots: [],
  });
  const { seedCharacterId: druidId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: 'Fineco',
    vocation: 'druid',
    snapshots: [],
  });
  const { seedCaptureId } = await seedCaptureFactory(db, {
    gameSnapshotId: seedSnapshotId,
    fileSha256: 'a'.repeat(64),
    huntId: seedHuntId,
    startedAt: CAPTURE_START,
    endedAt: new Date('2026-01-01T02:03:00.000Z'),
    memberCharacterIds: [paladinId, druidId],
  });

  const holy = { element: 'holy' as const, hits: 10, crits: 1, kills: 2 };

  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'trash',
    characterId: paladinId,
    damage: 800,
    ...holy,
  });
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'boss',
    characterId: paladinId,
    damage: 200,
    ...holy,
  });
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'all',
    characterId: paladinId,
    damage: 1000,
    element: 'holy',
    hits: 20,
    crits: 2,
    kills: 4,
  });
  // The druid's healing lives on the non-elemental row, as it does in `capture_stat` itself.
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'all',
    characterId: druidId,
    healingDone: 824,
    manaRestored: 400,
  });
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'all',
    characterId: druidId,
    element: 'ice',
    damage: 500,
    hits: 8,
  });
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'all',
    durationMs: 7_380_000,
    xp: 2_280_000,
    gold: 127_000,
  });
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'boss',
    durationMs: 1_180_000,
    xp: 500_000,
    gold: 27_000,
  });
  await seedCaptureStatFactory(db, {
    captureId: seedCaptureId,
    segment: 'trash',
    durationMs: 6_200_000,
    xp: 1_780_000,
    gold: 100_000,
  });

  return { seedCaptureId, paladinId, druidId };
}

describe('DrizzleCaptureReportDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('findReport', () => {
    it('should return the capture header with all three segments', async () => {
      const { sut, db } = await makeSut();
      const { seedCaptureId } = await seedReport(db);

      const report = await sut.findReport(seedCaptureId);

      expect(report).toEqual(
        expect.objectContaining({
          id: seedCaptureId,
          huntName: 'Glooth Bandit',
          startedAt: CAPTURE_START,
          isHeterogeneous: false,
        }),
      );
      expect(report?.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash', 'all']);
    });

    it('should fold a character into one entry carrying its per-element split', async () => {
      const { sut, db } = await makeSut();
      const { seedCaptureId, druidId } = await seedReport(db);

      const report = await sut.findReport(seedCaptureId);
      const all = report?.segments.find((segment) => segment.segment === 'all');
      const druid = all?.characters.find((each) => each.characterId === druidId);

      // Two rows in `capture_stat` — one elemental, one not — become one character entry whose
      // totals sum both, and whose element list carries only the elemental one.
      expect(druid).toEqual(
        expect.objectContaining({
          name: 'Fineco',
          damage: 500,
          healingDone: 824,
          manaRestored: 400,
        }),
      );
      expect(druid?.elements).toEqual([expect.objectContaining({ element: 'ice', damage: 500 })]);
    });

    it('should read duration and yields from the party row, never from a character', async () => {
      const { sut, db } = await makeSut();
      const { seedCaptureId } = await seedReport(db);

      const report = await sut.findReport(seedCaptureId);
      const boss = report?.segments.find((segment) => segment.segment === 'boss');
      const trash = report?.segments.find((segment) => segment.segment === 'trash');

      expect(boss).toEqual(
        expect.objectContaining({ durationMs: 1_180_000, xp: 500_000, gold: 27_000 }),
      );
      expect(trash?.durationMs).toBe(6_200_000);
      expect(boss?.characters.every((each) => each.characterId > 0)).toBe(true);
    });

    it('should return null for a capture id that does not exist', async () => {
      const { sut, db } = await makeSut();
      await seedReport(db);

      await expect(sut.findReport(999_999)).resolves.toBeUndefined();
    });

    it('should return a capture that has no stats at all rather than null', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedCaptureId } = await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'b'.repeat(64),
        startedAt: CAPTURE_START,
      });

      const report = await sut.findReport(seedCaptureId);

      // Existing-but-empty is not missing — the 404 turns on this distinction.
      expect(report?.id).toBe(seedCaptureId);
      expect(report?.segments).toHaveLength(3);
      expect(report?.segments.every((segment) => segment.characters.length === 0)).toBe(true);
    });

    it('should serve the whole report from a single query', async () => {
      const { db } = await makeSut();
      const { seedCaptureId } = await seedReport(db);
      const harness = await IntegrationTestSetup.getInstance();

      // A counting logger over the same container: materializing at ingest buys nothing if the
      // read then fans out one query per segment or per character.
      const statements: string[] = [];
      const pool = new Pool({ connectionString: harness.connectionUri });
      const counted = drizzle(pool, {
        schema: databaseSchema,
        logger: { logQuery: (query) => statements.push(query) },
      });

      try {
        const report = await new DrizzleCaptureReportDao(counted).findReport(seedCaptureId);

        expect(report?.segments).toHaveLength(3);
        expect(statements).toHaveLength(1);
        expect(statements[0]).not.toMatch(/combat_event|wave_stat/);
      } finally {
        await pool.end();
      }
    });
  });
});
