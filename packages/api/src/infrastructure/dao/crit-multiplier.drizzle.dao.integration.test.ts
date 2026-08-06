import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from './capture.drizzle.dao.integration.mock';
import { DrizzleCritMultiplierDao } from './crit-multiplier.drizzle.dao';
import {
  seedCombatEventFactory,
  seedWaveFactory,
} from './segment-damage.drizzle.dao.integration.mock';

const CAPTURE_START = new Date('2026-07-31T21:56:00.000Z');
const CAPTURE_END = new Date('2026-07-31T22:06:00.000Z');
const HIT_AT = new Date('2026-07-31T21:57:00.000Z');

let sequence = 0;

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleCritMultiplierDao(harness.db), harness, db: harness.db };
}

async function seedCapture(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  options?: { vocation?: 'paladin' | 'druid'; characterName?: string },
) {
  sequence += 1;
  const { seedSnapshotId } = await seedGameSnapshotFactory(db, String(sequence).padStart(64, 'e'));
  const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, `Mitmah Seer ${sequence}`);
  const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: options?.characterName ?? `Finorio ${sequence}`,
    vocation: options?.vocation ?? 'paladin',
    snapshots: [],
  });
  const { seedCaptureId } = await seedCaptureFactory(db, {
    gameSnapshotId: seedSnapshotId,
    fileSha256: String(sequence).padStart(64, 'f'),
    huntId: seedHuntId,
    startedAt: CAPTURE_START,
    endedAt: CAPTURE_END,
    memberCharacterIds: [seedCharacterId],
  });
  const { seedWaveId } = await seedWaveFactory(db, {
    captureId: seedCaptureId,
    waveNo: 1,
    startedAt: CAPTURE_START,
  });

  return { seedCaptureId, seedCharacterId, seedWaveId };
}

describe('DrizzleCritMultiplierDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('listCritMultipliers', () => {
    it('should return the crit and non-crit means grouped by character and element', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      for (const [element, amount, crit] of [
        ['physical', 1000, true],
        ['physical', 400, false],
        ['physical', 600, false],
        ['holy', 800, true],
        ['holy', 400, false],
      ] as const) {
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          element,
          amount,
          crit,
          at: HIT_AT,
        });
      }

      const rows = await sut.listCritMultipliers([seeded.seedCaptureId]);
      const physical = rows.find((each) => each.element === 'physical');
      const holy = rows.find((each) => each.element === 'holy');

      expect(rows).toHaveLength(2);
      expect(physical).toMatchObject({
        vocation: 'paladin',
        critHits: 1,
        nonCritHits: 2,
        critMean: 1000,
        nonCritMean: 500,
        multiplier: 2,
      });
      expect(holy).toMatchObject({ critHits: 1, nonCritHits: 1, multiplier: 2 });
    });

    it('should return a null multiplier rather than divide by zero when a pair has no crit hits', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        amount: 400,
        crit: false,
        at: HIT_AT,
      });

      const [row] = await sut.listCritMultipliers([seeded.seedCaptureId]);

      expect(row).toMatchObject({
        critHits: 0,
        nonCritHits: 1,
        critMean: null,
        nonCritMean: 400,
        multiplier: null,
      });
    });

    it('should return a null multiplier when a pair has crits but nothing to compare them against', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        amount: 1000,
        crit: true,
        at: HIT_AT,
      });

      const [row] = await sut.listCritMultipliers([seeded.seedCaptureId]);

      expect(row).toMatchObject({
        critHits: 1,
        nonCritHits: 0,
        nonCritMean: null,
        multiplier: null,
      });
    });

    /**
     * The number `stat-calibration.seeder.ts` §2 multiplies +3.89 pp of crit rate by. It is a
     * derivation input, so the arithmetic behind it has to be pinned somewhere that fails when it
     * changes.
     */
    it('should reproduce the 2.46× the critChance derivation relies on', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      // The paladin's recorded physical shape: a 1107 crit mean against a 450 non-crit mean.
      for (const [amount, crit] of [
        [1100, true],
        [1114, true],
        [440, false],
        [460, false],
      ] as const) {
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          element: 'physical',
          amount,
          crit,
          at: HIT_AT,
        });
      }

      const [row] = await sut.listCritMultipliers([seeded.seedCaptureId]);

      expect(row?.multiplier).toBeCloseTo(2.46, 10);
    });

    it('should exclude hits the game reported without an amount from both means', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        amount: 1000,
        crit: true,
        at: HIT_AT,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        amount: 500,
        crit: false,
        at: HIT_AT,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        amount: null,
        crit: false,
        at: HIT_AT,
      });

      const [row] = await sut.listCritMultipliers([seeded.seedCaptureId]);

      expect(row).toMatchObject({ nonCritHits: 1, nonCritMean: 500, multiplier: 2 });
    });

    it('should read every capture when the id list is empty', async () => {
      const { sut, db } = await makeSut();
      const first = await seedCapture(db, { characterName: 'Finorio' });
      const second = await seedCapture(db, { vocation: 'druid', characterName: 'Fineco' });

      for (const seeded of [first, second]) {
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          element: 'physical',
          amount: 900,
          crit: true,
          at: HIT_AT,
        });
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          element: 'physical',
          amount: 450,
          crit: false,
          at: HIT_AT,
        });
      }

      const rows = await sut.listCritMultipliers([]);

      expect(rows).toHaveLength(2);
      expect(rows.map((each) => each.vocation).sort()).toEqual(['druid', 'paladin']);
    });

    it('should count only dealt events, never damage taken', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        kind: 'taken',
        element: 'physical',
        amount: 900,
        crit: true,
        at: HIT_AT,
      });

      await expect(sut.listCritMultipliers([seeded.seedCaptureId])).resolves.toEqual([]);
    });
  });

  describe('listCritMultipliersByFoe', () => {
    it('should split one character and element into a row per foe', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      for (const [foeName, amount, crit] of [
        ['Mitmah Seer', 1200, true],
        ['Mitmah Seer', 450, false],
        ['Grimeleech', 1560, true],
        ['Grimeleech', 780, false],
      ] as const) {
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          element: 'physical',
          foeName,
          amount,
          crit,
          at: HIT_AT,
        });
      }

      const rows = await sut.listCritMultipliersByFoe([seeded.seedCaptureId]);

      expect(rows).toHaveLength(2);
      // The finding gap B lands on: one character, one element, one build — two multipliers.
      expect(rows.find((each) => each.foeName === 'Mitmah Seer')?.multiplier).toBeCloseTo(2.667, 3);
      expect(rows.find((each) => each.foeName === 'Grimeleech')?.multiplier).toBe(2);
    });

    it('should not carry a foe name on the character-and-element read', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        foeName: 'Mitmah Seer',
        amount: 450,
        at: HIT_AT,
      });

      const [row] = await sut.listCritMultipliers([seeded.seedCaptureId]);

      expect(row).not.toHaveProperty('foeName');
    });
  });
});
