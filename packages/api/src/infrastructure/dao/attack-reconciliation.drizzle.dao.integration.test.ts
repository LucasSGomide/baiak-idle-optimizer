import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { seedAttackTickFactory } from './attack-reconciliation.drizzle.dao.integration.mock';
import { DrizzleAttackReconciliationDao } from './attack-reconciliation.drizzle.dao';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from './capture.drizzle.dao.integration.mock';
import {
  seedCombatEventFactory,
  seedWaveFactory,
} from './segment-damage.drizzle.dao.integration.mock';

const CAPTURE_START = new Date('2026-07-31T21:56:00.000Z');
const CAPTURE_END = new Date('2026-07-31T22:06:00.000Z');

/** One tick at 1000 ms, so its window is exactly `[TICK, TICK + 1s)`. */
const TICK = new Date('2026-07-31T21:57:00.000Z');
const INSIDE_TICK = new Date('2026-07-31T21:57:00.400Z');
/** The instant the window ends — already the next attack's, because the window is half-open. */
const AFTER_TICK = new Date('2026-07-31T21:57:01.000Z');

let sequence = 0;

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleAttackReconciliationDao(harness.db), harness, db: harness.db };
}

/** One capture, one wave, one paladin — the smallest thing the reconciliation has an opinion on. */
async function seedCapture(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  options?: { characterName?: string },
) {
  sequence += 1;
  // One game snapshot per capture: the sha is its natural key, so two captures in one test need
  // two distinct ones.
  const { seedSnapshotId } = await seedGameSnapshotFactory(db, String(sequence).padStart(64, 'd'));
  const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, `Mitmah Seer ${sequence}`);
  const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: options?.characterName ?? `Finorio ${sequence}`,
    vocation: 'paladin',
    snapshots: [],
  });
  const { seedCaptureId } = await seedCaptureFactory(db, {
    gameSnapshotId: seedSnapshotId,
    fileSha256: String(sequence).padStart(64, 'c'),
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

describe('DrizzleAttackReconciliationDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('listReconciliation', () => {
    it('should return nothing for an empty id list without going to the database', async () => {
      const { sut } = await makeSut();

      await expect(sut.listReconciliation([])).resolves.toEqual([]);
    });

    it('should count ticks against the dealt events one interval accounts for', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        at: TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        amount: 420,
        at: TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        amount: 380,
        at: INSIDE_TICK,
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row).toMatchObject({
        captureId: seeded.seedCaptureId,
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        vocation: 'paladin',
        ticks: 1,
        meanIntervalMs: 1000,
        emptyTicks: 0,
        dealt: 2,
        matched: 2,
        unmatched: 0,
        // Damage per attack, which is the number that has to move for more attacks to be worth
        // anything.
        matchedAmount: 800,
      });
    });

    it('should report a dealt event outside every tick interval as unmatched rather than drop it', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        at: TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        amount: 500,
        at: INSIDE_TICK,
      });
      // Exactly one interval after the tick: the window is half-open, so this belongs to no attack.
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        amount: 900,
        at: AFTER_TICK,
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row).toMatchObject({ dealt: 2, matched: 1, unmatched: 1, matchedAmount: 500 });
    });

    it('should return a zero matched count for ticks with no combat events at all', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        at: TICK,
      });

      const rows = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        ticks: 1,
        // The "extra attacks miss" arm, stated as a count rather than as an absent row.
        emptyTicks: 1,
        dealt: 0,
        matched: 0,
        unmatched: 0,
        matchedAmount: 0,
      });
    });

    it('should return damage with no tick behind it rather than hiding it', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        amount: 700,
        at: TICK,
      });

      const rows = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        ticks: 0,
        meanIntervalMs: null,
        dealt: 1,
        matched: 0,
        unmatched: 1,
        matchedAmount: 0,
      });
    });

    it('should keep the two arms of an A/B pair on separate rows', async () => {
      const { sut, db } = await makeSut();
      const fast = await seedCapture(db, { characterName: 'Finorio rapid 10' });
      const slow = await seedCapture(db, { characterName: 'Finorio rapid 1' });

      await seedAttackTickFactory(db, {
        waveId: fast.seedWaveId,
        characterId: fast.seedCharacterId,
        intervalMs: 1724.1,
        at: TICK,
      });
      await seedAttackTickFactory(db, {
        waveId: slow.seedWaveId,
        characterId: slow.seedCharacterId,
        intervalMs: 1951.2,
        at: TICK,
      });

      const rows = await sut.listReconciliation([fast.seedCaptureId, slow.seedCaptureId]);

      expect(rows).toHaveLength(2);
      expect(rows.map((each) => each.captureId)).toEqual([fast.seedCaptureId, slow.seedCaptureId]);
      expect(rows.map((each) => each.meanIntervalMs)).toEqual([1724.1, 1951.2]);
    });

    it('should keep each wave of a capture on its own row', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);
      const { seedWaveId: secondWaveId } = await seedWaveFactory(db, {
        captureId: seeded.seedCaptureId,
        waveNo: 2,
        startedAt: CAPTURE_START,
      });

      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        at: TICK,
      });
      await seedAttackTickFactory(db, {
        waveId: secondWaveId,
        characterId: seeded.seedCharacterId,
        at: TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: secondWaveId,
        characterId: seeded.seedCharacterId,
        amount: 300,
        at: INSIDE_TICK,
      });

      const rows = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(rows).toHaveLength(2);
      expect(rows.map((each) => each.dealt)).toEqual([0, 1]);
    });

    it('should ignore ticks and events whose actor never resolved to a party member', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: null,
        at: TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: null,
        amount: 500,
        at: INSIDE_TICK,
      });

      await expect(sut.listReconciliation([seeded.seedCaptureId])).resolves.toEqual([]);
    });

    it('should count only dealt events, never damage taken', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        at: TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        kind: 'taken',
        amount: 500,
        at: INSIDE_TICK,
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row).toMatchObject({ ticks: 1, emptyTicks: 1, dealt: 0 });
    });
  });

  /**
   * The measurement roadmap 38 could not make. Attack speed scales the basic hit alone, so the
   * pooled damage-per-attack figure is diluted by a spell rotation on fixed cooldowns — and until
   * `source_kind` existed there was no way to divide the two.
   */
  describe('the basic-attack and spell split', () => {
    /** One tick wide enough to hold four hits, so every hit below is matched. */
    async function seedFourHits(
      db: Awaited<ReturnType<typeof makeSut>>['db'],
      seeded: Awaited<ReturnType<typeof seedCapture>>,
    ) {
      await seedAttackTickFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        intervalMs: 4000,
        at: TICK,
      });
    }

    it('should split matched damage by what produced the hit', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);
      await seedFourHits(db, seeded);

      for (const [sourceKind, amount] of [
        ['basic', 400],
        ['spell', 500],
        ['weapon_element', 100],
      ] as const) {
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          sourceKind,
          amount,
          at: INSIDE_TICK,
        });
      }

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row?.matchedAmount).toBe(1000);
      expect(row?.matchedAmountBySource).toEqual({
        basic: 400,
        spell: 500,
        weaponElement: 100,
        unattributed: 0,
      });
      expect(row?.basicHits).toBe(1);
    });

    it('should keep an unattributed hit in its own bucket, never in the basic one', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);
      await seedFourHits(db, seeded);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        sourceKind: 'basic',
        amount: 200,
        at: INSIDE_TICK,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        sourceKind: null,
        amount: 800,
        at: INSIDE_TICK,
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row?.matchedAmountBySource.basic).toBe(200);
      expect(row?.matchedAmountBySource.unattributed).toBe(800);
      expect(row?.basicHits).toBe(1);
    });

    /**
     * Captures 68–71 predate the recorder keeping `fx.projectile`, and those frames were dropped
     * before storage — so they can never be back-filled. Coming back wholly unattributed is the
     * correct answer for them, and an all-zero split that looked like missing data would not be.
     */
    it('should read a capture recorded before the projectile frames as wholly unattributed', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);
      await seedFourHits(db, seeded);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        amount: 900,
        at: INSIDE_TICK,
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row?.matchedAmount).toBe(900);
      expect(row?.matchedAmountBySource).toEqual({
        basic: 0,
        spell: 0,
        weaponElement: 0,
        unattributed: 900,
      });
      expect(row?.basicGapMedianMs).toBeNull();
    });

    it('should measure the swing cadence as the median gap between basic hits', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      // Gaps of 2000, 1000 and 2000 ms — a median of 2000, where the mean would be 1667.
      for (const offsetMs of [0, 2000, 3000, 5000]) {
        await seedCombatEventFactory(db, {
          waveId: seeded.seedWaveId,
          characterId: seeded.seedCharacterId,
          sourceKind: 'basic',
          amount: 100,
          at: new Date(TICK.getTime() + offsetMs),
        });
      }
      // A spell in the middle of the swings, which must not shorten a single gap.
      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        sourceKind: 'spell',
        amount: 100,
        at: new Date(TICK.getTime() + 2500),
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row?.basicGapMedianMs).toBe(2000);
    });

    it('should report no cadence for a group holding one basic hit, which is no period', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.seedWaveId,
        characterId: seeded.seedCharacterId,
        sourceKind: 'basic',
        amount: 100,
        at: TICK,
      });

      const [row] = await sut.listReconciliation([seeded.seedCaptureId]);

      expect(row?.basicGapMedianMs).toBeNull();
    });
  });
});
