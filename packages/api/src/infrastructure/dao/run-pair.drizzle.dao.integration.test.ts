import { NotFoundException } from '@nestjs/common';

import { CompareRunPairUseCase } from '../../application/read/compare-run-pair.use-case';
import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { Element } from '../../domain/value-object/element.enum';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from './capture.drizzle.dao.integration.mock';
import { DrizzleRunPairDao } from './run-pair.drizzle.dao';
import { seedBuildFactory, seedTalentNodeFactory } from './run-pair.drizzle.dao.integration.mock';
import { DrizzleSegmentDamageDao } from './segment-damage.drizzle.dao';
import {
  seedCombatEventFactory,
  seedWaveFactory,
} from './segment-damage.drizzle.dao.integration.mock';

/** The shape of the real pair: `Tactics Off` at 22:07, `Tactics On` before it at 21:56. */
const OFF_BUILD_AT = new Date('2026-07-31T22:07:40.000Z');
const OFF_RUN_AT = new Date('2026-07-31T22:07:55.000Z');
const OFF_RUN_END = new Date('2026-07-31T22:12:55.000Z');
const ON_BUILD_AT = new Date('2026-07-31T21:50:53.000Z');
const ON_RUN_AT = new Date('2026-07-31T21:56:21.000Z');
const ON_RUN_END = new Date('2026-07-31T22:01:21.000Z');

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const segmentDamageDao = new DrizzleSegmentDamageDao(harness.db);
  const runPairDao = new DrizzleRunPairDao(harness.db);

  return {
    sut: new CompareRunPairUseCase(runPairDao, segmentDamageDao),
    runPairDao,
    harness,
    db: harness.db,
  };
}

/**
 * Both runs of the 2026-07-31 pair: same hunt, same roster, two distinct builds whose only
 * difference is `p_tactics`, and a damage rate that is measurably higher on the `on` side.
 */
async function seedPair(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  options?: { sameBuildForBoth?: boolean },
) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, 'Dark Torturer');
  const { seedNodeId } = await seedTalentNodeFactory(db, {
    gameSnapshotId: seedSnapshotId,
    gameKey: 'p_tactics',
  });
  const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: 'Finorio',
    vocation: 'paladin',
    snapshots: [],
  });

  const { seedSnapshotId: onBuildId } = await seedBuildFactory(db, {
    characterId: seedCharacterId,
    gameSnapshotId: seedSnapshotId,
    level: 268,
    buildHash: 'tactics-on',
    createdAt: ON_BUILD_AT,
    ranks: { [seedNodeId]: 3 },
  });
  const { seedSnapshotId: offBuildId } = await seedBuildFactory(db, {
    characterId: seedCharacterId,
    gameSnapshotId: seedSnapshotId,
    level: 268,
    buildHash: 'tactics-off',
    createdAt: OFF_BUILD_AT,
    ranks: options?.sameBuildForBoth === true ? { [seedNodeId]: 3 } : {},
  });

  const runs = await Promise.all(
    [
      {
        sha: 'c'.repeat(64),
        startedAt: ON_RUN_AT,
        endedAt: ON_RUN_END,
        snapshotId: onBuildId,
        damage: 3000,
      },
      {
        sha: 'd'.repeat(64),
        startedAt: OFF_RUN_AT,
        endedAt: OFF_RUN_END,
        snapshotId: offBuildId,
        damage: 1500,
      },
    ].map(async (run) => {
      const { seedCaptureId } = await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: run.sha,
        huntId: seedHuntId,
        startedAt: run.startedAt,
        endedAt: run.endedAt,
        startSnapshotId: run.snapshotId,
        memberCharacterIds: [seedCharacterId],
      });

      return { seedCaptureId, ...run };
    }),
  );

  for (const run of runs) {
    const { seedWaveId } = await seedWaveFactory(db, {
      captureId: run.seedCaptureId,
      startedAt: run.startedAt,
    });

    // Two events, so the interval has counts to work with on both sides.
    for (const share of [0.5, 0.5]) {
      await seedCombatEventFactory(db, {
        waveId: seedWaveId,
        characterId: seedCharacterId,
        element: 'physical',
        amount: run.damage * share,
        at: new Date(run.startedAt.getTime() + 1000),
      });
    }
  }

  const [onRun, offRun] = runs;

  return {
    onCaptureId: onRun?.seedCaptureId as number,
    offCaptureId: offRun?.seedCaptureId as number,
  };
}

describe('DrizzleRunPairDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should resolve each side by created_at rather than the mutable captured_at', async () => {
    const { runPairDao, db } = await makeSut();
    const { offCaptureId } = await seedPair(db);

    const side = await runPairDao.findRunSide(offCaptureId);

    // Every seeded build carries a captured_at of 2099 — ordering by it would resolve the run to
    // the wrong build, or to one that did not exist yet.
    expect(side?.ranksByCharacterId[1] ?? Object.values(side?.ranksByCharacterId ?? {})[0]).toEqual(
      {},
    );
  });

  it('should return undefined for a capture that does not exist', async () => {
    const { runPairDao } = await makeSut();

    await expect(runPairDao.findRunSide(-1)).resolves.toBeUndefined();
  });

  describe('through CompareRunPairUseCase', () => {
    it('should report the per-element delta and the differing node with its rank change', async () => {
      const { sut, db } = await makeSut();
      const { onCaptureId, offCaptureId } = await seedPair(db);

      const result = await sut.execute(offCaptureId, onCaptureId);

      expect(result.isComparable).toBe(true);
      expect(result.independentVariable?.gameKey).toBe('p_tactics');
      expect(result.independentVariable?.before).toBe(0);
      expect(result.independentVariable?.after).toBe(3);

      const physical = result.characters[0]?.elements.find(
        (each) => each.element === Element.PHYSICAL,
      );

      // 3000 over the same segment length as 1500 — twice the rate.
      expect(physical?.ratio).toBeCloseTo(2, 5);
      expect(physical?.ratioInterval?.low).toBeLessThan(2);
      expect(physical?.ratioInterval?.high).toBeGreaterThan(2);
    });

    it('should refuse a pair whose two builds are identical', async () => {
      const { sut, db } = await makeSut();
      const { onCaptureId, offCaptureId } = await seedPair(db, { sameBuildForBoth: true });

      const result = await sut.execute(offCaptureId, onCaptureId);

      expect(result.isComparable).toBe(false);
      expect(result.characters).toHaveLength(0);
    });

    it('should raise a NotFoundException for an unknown capture id', async () => {
      const { sut, db } = await makeSut();
      const { onCaptureId } = await seedPair(db);

      await expect(sut.execute(onCaptureId, -1)).rejects.toThrow(NotFoundException);
    });
  });
});
