import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import { DrizzleCaptureDao } from './capture.drizzle.dao';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from './capture.drizzle.dao.integration.mock';

const CAPTURE_START = new Date('2026-01-02T00:00:00.000Z');
const BEFORE_START = new Date('2026-01-01T00:00:00.000Z');

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const sut = new DrizzleCaptureDao(harness.db);

  return { sut, harness, db: harness.db };
}

describe('DrizzleCaptureDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    jest.restoreAllMocks();
  });

  describe('listCaptures', () => {
    it('should return every capture newest first, with its hunt name and window', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'a'.repeat(64),
        huntId: seedHuntId,
        startedAt: BEFORE_START,
        endedAt: new Date('2026-01-01T02:03:00.000Z'),
      });
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'b'.repeat(64),
        huntId: seedHuntId,
        startedAt: CAPTURE_START,
        endedAt: new Date('2026-01-02T01:00:00.000Z'),
      });

      const result = await sut.listCaptures();

      expect(result).toHaveLength(2);
      expect(result[0]?.startedAt).toEqual(CAPTURE_START);
      expect(result[1]?.startedAt).toEqual(BEFORE_START);
      expect(result[0]?.huntName).toBe('Troll Cave');
      expect(result[0]?.endedAt).toEqual(new Date('2026-01-02T01:00:00.000Z'));
    });

    it('should return nulls for a capture with no hunt and no end', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'c'.repeat(64),
        startedAt: CAPTURE_START,
      });

      const result = await sut.listCaptures();

      expect(result).toHaveLength(1);
      expect(result[0]?.huntName).toBeNull();
      expect(result[0]?.endedAt).toBeNull();
    });

    it('should return the recorder generation a capture was recorded with', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'e'.repeat(64),
        startedAt: CAPTURE_START,
        userscriptVersion: '2.7.0',
      });

      const result = await sut.listCaptures();

      expect(result[0]?.userscriptVersion).toBe('2.7.0');
    });

    it('should return a null version for a capture recorded before userscript 2.7.0', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'f'.repeat(64),
        startedAt: CAPTURE_START,
      });

      const result = await sut.listCaptures();

      expect(result[0]?.userscriptVersion).toBeNull();
    });

    it('should carry the heterogeneity flag with its reason and change timestamp', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const changedAt = new Date('2026-01-02T01:22:00.000Z');
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'd'.repeat(64),
        startedAt: CAPTURE_START,
        isHeterogeneous: true,
        reason: HeterogeneityReason.LEVELUP,
        heterogeneousAt: changedAt,
      });

      const result = await sut.listCaptures();

      expect(result[0]?.isHeterogeneous).toBe(true);
      expect(result[0]?.reason).toBe(HeterogeneityReason.LEVELUP);
      expect(result[0]?.heterogeneousAt).toEqual(changedAt);
    });

    it('should report a homogeneous capture with a false flag and null reason', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'e'.repeat(64),
        startedAt: CAPTURE_START,
      });

      const result = await sut.listCaptures();

      expect(result[0]?.isHeterogeneous).toBe(false);
      expect(result[0]?.reason).toBeNull();
      expect(result[0]?.heterogeneousAt).toBeNull();
    });

    it("should span the party's levels from each member's snapshot before the capture started", async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedCharacterId: paladinId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        // The later snapshot is still before the capture, so 120 wins over 118.
        snapshots: [
          { level: 118, capturedAt: new Date('2025-12-01T00:00:00.000Z') },
          { level: 120, capturedAt: BEFORE_START },
        ],
      });
      const { seedCharacterId: druidId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Fineco',
        vocation: 'druid',
        snapshots: [
          { level: 115, capturedAt: BEFORE_START },
          // Taken after the capture started — must not be read.
          { level: 130, capturedAt: new Date('2026-01-03T00:00:00.000Z') },
        ],
      });
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'f'.repeat(64),
        startedAt: CAPTURE_START,
        memberCharacterIds: [paladinId, druidId],
      });

      const result = await sut.listCaptures();

      expect(result[0]?.partyLevelRange).toEqual({ min: 115, max: 120 });
    });

    it('should return a null level range when no member was snapshotted before the capture', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        snapshots: [{ level: 130, capturedAt: new Date('2026-01-03T00:00:00.000Z') }],
      });
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: '1'.repeat(64),
        startedAt: CAPTURE_START,
        memberCharacterIds: [seedCharacterId],
      });

      const result = await sut.listCaptures();

      expect(result[0]?.partyLevelRange).toBeNull();
    });

    it('should build every capture level range without a per-capture query', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        snapshots: [{ level: 120, capturedAt: BEFORE_START }],
      });
      for (const [index, sha] of ['2', '3', '4'].entries()) {
        await seedCaptureFactory(db, {
          gameSnapshotId: seedSnapshotId,
          fileSha256: sha.repeat(64),
          startedAt: new Date(CAPTURE_START.getTime() + index * 3_600_000),
          memberCharacterIds: [seedCharacterId],
        });
      }
      const select = jest.spyOn(db, 'select');
      const selectDistinctOn = jest.spyOn(db, 'selectDistinctOn');

      const result = await sut.listCaptures();

      expect(result).toHaveLength(3);
      for (const item of result) {
        expect(item.partyLevelRange).toEqual({ min: 120, max: 120 });
      }
      // Two statements total, whatever the capture count — the ranges are one grouped read.
      expect(select).toHaveBeenCalledTimes(1);
      expect(selectDistinctOn).toHaveBeenCalledTimes(1);
    });
  });
});
