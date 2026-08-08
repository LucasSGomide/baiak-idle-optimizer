import { UnprocessableEntityException } from '@nestjs/common';

import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { toSegmentDamageRate } from '../../application/read/segment-damage.util';
import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from './capture.drizzle.dao.integration.mock';
import { DrizzleSegmentDamageDao } from './segment-damage.drizzle.dao';
import {
  seedCombatEventFactory,
  seedWaveFactory,
} from './segment-damage.drizzle.dao.integration.mock';

/** A ten-minute capture that goes heterogeneous at the two-minute mark. */
const CAPTURE_START = new Date('2026-07-31T21:56:00.000Z');
const CAPTURE_END = new Date('2026-07-31T22:06:00.000Z');
const HETEROGENEOUS_AT = new Date('2026-07-31T21:58:00.000Z');
const INSIDE = new Date('2026-07-31T21:57:00.000Z');
const OUTSIDE = new Date('2026-07-31T22:00:00.000Z');

let sequence = 0;

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleSegmentDamageDao(harness.db), harness, db: harness.db };
}

/**
 * One capture with two waves — one wholly inside the homogeneous segment, one wholly after it —
 * so that "excluded" and "included" are distinguishable by which wave an event sits in.
 */
async function seedCapture(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  options?: { heterogeneousAt?: Date | null; endedAt?: Date | null },
) {
  sequence += 1;
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, `Dark Torturer ${sequence}`);
  const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: `Finorio ${sequence}`,
    vocation: 'paladin',
    snapshots: [],
  });
  const { seedCaptureId } = await seedCaptureFactory(db, {
    gameSnapshotId: seedSnapshotId,
    fileSha256: String(sequence).padStart(64, 'b'),
    huntId: seedHuntId,
    startedAt: CAPTURE_START,
    endedAt: options?.endedAt === undefined ? CAPTURE_END : options.endedAt,
    isHeterogeneous: (options?.heterogeneousAt ?? null) !== null,
    reason: (options?.heterogeneousAt ?? null) !== null ? HeterogeneityReason.LEVELUP : null,
    heterogeneousAt: options?.heterogeneousAt ?? null,
    memberCharacterIds: [seedCharacterId],
  });

  const { seedWaveId: earlyWaveId } = await seedWaveFactory(db, {
    captureId: seedCaptureId,
    waveNo: 1,
    startedAt: CAPTURE_START,
  });
  const { seedWaveId: lateWaveId } = await seedWaveFactory(db, {
    captureId: seedCaptureId,
    waveNo: 2,
    startedAt: OUTSIDE,
  });

  return { seedCaptureId, seedCharacterId, earlyWaveId, lateWaveId };
}

describe('DrizzleSegmentDamageDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('findSegmentDamage', () => {
    it('should return undefined for a capture that does not exist', async () => {
      const { sut } = await makeSut();

      await expect(sut.findSegmentDamage(-1)).resolves.toBeUndefined();
    });

    it('should exclude every event at or after the heterogeneity instant', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db, { heterogeneousAt: HETEROGENEOUS_AT });

      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        amount: 500,
        at: INSIDE,
      });
      // Exactly on the boundary — already on the far side of the change.
      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        amount: 999,
        at: HETEROGENEOUS_AT,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.lateWaveId,
        characterId: seeded.seedCharacterId,
        amount: 999,
        at: OUTSIDE,
      });

      const result = await sut.findSegmentDamage(seeded.seedCaptureId);

      expect(result?.groups).toHaveLength(1);
      expect(result?.groups[0]?.amount).toBe(500);
      expect(result?.groups[0]?.events).toBe(1);
    });

    it('should aggregate every wave when the capture stayed homogeneous', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        amount: 500,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.lateWaveId,
        characterId: seeded.seedCharacterId,
        amount: 700,
        at: OUTSIDE,
      });

      const result = await sut.findSegmentDamage(seeded.seedCaptureId);

      expect(result?.groups[0]?.amount).toBe(1200);
      expect(result?.groups[0]?.events).toBe(2);
    });

    it('should sum an absent amount as nothing while still counting the event', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        amount: 500,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        amount: null,
        at: INSIDE,
      });

      const result = await sut.findSegmentDamage(seeded.seedCaptureId);

      expect(result?.groups[0]?.amount).toBe(500);
      expect(result?.groups[0]?.events).toBe(2);
      expect(result?.groups[0]?.measured).toBe(1);
    });

    it('should group by kind and element rather than pooling them', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        element: 'holy',
        amount: 500,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        element: 'physical',
        amount: 300,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        kind: 'taken',
        element: 'fire',
        amount: 900,
        at: INSIDE,
      });

      const result = await sut.findSegmentDamage(seeded.seedCaptureId);
      const dealt = result?.groups.filter((each) => each.kind === CombatEventKind.DEALT) ?? [];

      expect(result?.groups).toHaveLength(3);
      expect(dealt).toHaveLength(2);
      expect(dealt.find((each) => each.element === Element.HOLY)?.amount).toBe(500);
      expect(dealt.find((each) => each.element === Element.PHYSICAL)?.amount).toBe(300);
    });

    it('should drop an event whose actor never resolved to a party member', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db);

      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: null,
        amount: 500,
        at: INSIDE,
      });

      const result = await sut.findSegmentDamage(seeded.seedCaptureId);

      expect(result?.groups).toHaveLength(0);
    });
  });

  /** The DAO and the rate derivation together — what the endpoint actually answers. */
  describe('with toSegmentDamageRate', () => {
    it('should measure the segment rather than the declared capture duration', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db, { heterogeneousAt: HETEROGENEOUS_AT });

      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        amount: 1200,
        at: INSIDE,
      });

      const readModel = await sut.findSegmentDamage(seeded.seedCaptureId);
      const result = toSegmentDamageRate(readModel!);

      // Two minutes of the declared ten, so eight tenths are discarded.
      expect(result.segmentDurationMs).toBe(120_000);
      expect(result.discardedShare).toBeCloseTo(0.8, 10);
      // 1200 over 120 seconds — not over the 600 the capture declares.
      expect(result.characters[0]?.damagePerSecond).toBe(10);
    });

    it('should raise rather than return zero when the segment holds no damage', async () => {
      const { sut, db } = await makeSut();
      const seeded = await seedCapture(db, { heterogeneousAt: HETEROGENEOUS_AT });

      // Every dealt event lands after the change; only damage taken falls inside.
      await seedCombatEventFactory(db, {
        waveId: seeded.earlyWaveId,
        characterId: seeded.seedCharacterId,
        kind: 'taken',
        amount: 300,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: seeded.lateWaveId,
        characterId: seeded.seedCharacterId,
        amount: 900,
        at: OUTSIDE,
      });

      const readModel = await sut.findSegmentDamage(seeded.seedCaptureId);

      expect(() => toSegmentDamageRate(readModel!)).toThrow(UnprocessableEntityException);
    });
  });

  /**
   * A standalone boss run announces no waves, so its combat hangs off one synthetic phase carrying
   * the sentinel `cycle = 0, wave_no = 0` (roadmap 50). Nothing in this read knows that — it joins
   * through `wave` by capture — and this is the test that says so, because roadmap 49 judges every
   * boss pull by the window and the damage-taken split this returns.
   */
  describe('with a boss run', () => {
    it('should window the fight and split damage taken, counting the synthetic phase', async () => {
      const { sut, db } = await makeSut();
      sequence += 1;
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedCharacterId: knightId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: `Finork ${sequence}`,
        vocation: 'knight',
        snapshots: [],
      });
      const { seedCharacterId: paladinId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: `Finorio ${sequence}`,
        vocation: 'paladin',
        snapshots: [],
      });
      // A boss run has no hunt: the wave announcements around the fight belong to the hunt the
      // player walked back into afterwards.
      const { seedCaptureId } = await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: String(sequence).padStart(64, 'c'),
        huntId: null,
        kind: 'boss_run',
        startedAt: CAPTURE_START,
        endedAt: CAPTURE_END,
        memberCharacterIds: [knightId, paladinId],
      });
      const { seedWaveId: phaseId } = await seedWaveFactory(db, {
        captureId: seedCaptureId,
        cycle: 0,
        waveNo: 0,
        startedAt: CAPTURE_START,
      });

      await seedCombatEventFactory(db, {
        waveId: phaseId,
        characterId: paladinId,
        amount: 4000,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: phaseId,
        characterId: knightId,
        kind: 'taken',
        amount: 920,
        at: INSIDE,
      });
      await seedCombatEventFactory(db, {
        waveId: phaseId,
        characterId: paladinId,
        kind: 'taken',
        amount: 80,
        at: INSIDE,
      });

      const result = await sut.findSegmentDamage(seedCaptureId);
      const taken = result?.groups.filter((each) => each.kind === CombatEventKind.TAKEN) ?? [];

      expect(result?.window.startedAt).toEqual(CAPTURE_START);
      expect(result?.window.endedAt).toEqual(CAPTURE_END);
      expect(taken).toHaveLength(2);
      expect(taken.find((each) => each.vocation === Vocation.KNIGHT)?.amount).toBe(920);
      expect(taken.find((each) => each.vocation === Vocation.PALADIN)?.amount).toBe(80);
    });
  });
});
