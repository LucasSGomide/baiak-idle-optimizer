import { eq } from 'drizzle-orm';

import { capture, wave } from '../../config/database/schemas/capture.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import { Capture, type CapturePropsType } from '../../domain/aggregate/capture.aggregate';
import { Wave } from '../../domain/entity/wave.entity';
import { DrizzleCaptureRepository } from './capture.drizzle.repository';

const START = new Date('2026-01-01T00:00:00.000Z');

type MakeSutPropsType = {
  overrides?: Partial<CapturePropsType>;
};

async function makeSut(props?: MakeSutPropsType) {
  const harness = await IntegrationTestHarness.getInstance();
  const sut = new DrizzleCaptureRepository(harness.db);

  const mockWaves = [
    Wave.create({
      cycle: 1,
      waveNo: 9,
      isBoss: false,
      startedAt: START,
      endedAt: new Date('2026-01-01T00:00:14.000Z'),
    }),
    Wave.create({
      cycle: 1,
      waveNo: 10,
      isBoss: true,
      startedAt: new Date('2026-01-01T00:00:14.000Z'),
      endedAt: undefined,
    }),
  ];

  const buildCapture = (overrides?: Partial<CapturePropsType>) =>
    Capture.create({
      fileSha256: 'a'.repeat(64),
      filePath: '/any-capture-root/aaaa.ndjson',
      userscriptVersion: '1.3.0',
      huntGameKey: undefined,
      startedAt: START,
      endedAt: new Date('2026-01-01T02:03:00.000Z'),
      waves: mockWaves,
      ...props?.overrides,
      ...overrides,
    });

  return { sut, harness, db: harness.db, buildCapture, mockCapture: buildCapture() };
}

/** `capture.game_snapshot_id` is NOT NULL, so a reference bundle must exist before any load. */
async function seedGameSnapshot(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  return seedSnapshotId;
}

describe('DrizzleCaptureRepository', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('save', () => {
    it('should persist the capture with one row per wave', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      const { captureId, waveCount } = await sut.save(mockCapture);

      expect(waveCount).toBe(2);

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow).toEqual(
        expect.objectContaining({
          fileSha256: 'a'.repeat(64),
          userscriptVersion: '1.3.0',
          startedAt: START,
        }),
      );

      const waveRows = await db.select().from(wave).where(eq(wave.captureId, captureId));
      expect(waveRows).toHaveLength(2);
      expect(waveRows.map((row) => [row.waveNo, row.isBoss])).toEqual(
        expect.arrayContaining([
          [9, false],
          [10, true],
        ]),
      );
      // The final wave of a capture is still open — the recording stopped first.
      expect(waveRows.find((row) => row.waveNo === 10)?.endedAt).toBeNull();
    });

    it('should resolve the hunt game key onto its reference row', async () => {
      const { sut, db, buildCapture } = await makeSut();
      const snapshotId = await seedGameSnapshot(db);
      const huntRow = firstRow(
        await db
          .insert(hunt)
          .values({
            gameKey: 'glooth-cave',
            name: 'Glooth Bandit',
            minLevel: 150,
            firstSeenSnapshotId: snapshotId,
            lastSeenSnapshotId: snapshotId,
          })
          .returning({ id: hunt.id }),
      );

      const { captureId } = await sut.save(buildCapture({ huntGameKey: 'glooth-cave' }));

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBe(huntRow.id);
    });

    it('should leave the hunt null when the key has no reference row, rather than failing the load', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      const { captureId } = await sut.save(buildCapture({ huntGameKey: 'not-a-seeded-hunt' }));

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBeNull();
    });

    it('should leave no capture row behind when the wave insert fails mid-transaction', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      // Two waves with the same (cycle, wave_no) violate the unique constraint on the second row,
      // after the capture row has already been inserted inside the same transaction.
      const duplicated = Wave.create({
        cycle: 1,
        waveNo: 1,
        isBoss: false,
        startedAt: START,
        endedAt: undefined,
      });

      await expect(sut.save(buildCapture({ waves: [duplicated, duplicated] }))).rejects.toThrow(
        'Failed to persist capture',
      );

      expect(await db.select().from(capture)).toEqual([]);
    });

    it('should reject a second capture carrying the same file sha256', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      await sut.save(mockCapture);

      await expect(sut.save(mockCapture)).rejects.toThrow('Failed to persist capture');
      expect(await db.select().from(capture)).toHaveLength(1);
    });
  });

  describe('findIdBySha256', () => {
    it('should return the id of an already-loaded file', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const { captureId } = await sut.save(mockCapture);

      await expect(sut.findIdBySha256('a'.repeat(64))).resolves.toBe(captureId);
    });

    it('should return undefined for a file that has never been loaded', async () => {
      const { sut } = await makeSut();

      await expect(sut.findIdBySha256('b'.repeat(64))).resolves.toBeUndefined();
    });
  });
});
