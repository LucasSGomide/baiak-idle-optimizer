import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import {
  MonsterProfile,
  type WeightedProfileType,
} from '../../domain/value-object/monster-profile.vo';
import { TargetContextKind } from '../../domain/value-object/target-context-kind.enum';
import { TargetVariant } from '../../domain/value-object/target-variant.enum';
import { FIGHT_DURATION, TargetContext } from '../../domain/value-object/target-context.vo';
import { VariantMultipliers } from '../../domain/value-object/variant-multipliers.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import {
  TARGET_REFERENCE_DAO,
  type HuntMonsterReadModel,
  type TargetReferenceDao,
} from '../dao/target-reference.dao';
import { toMonsterStats } from './target-context.util';

export type BuildHuntContextInputType = {
  huntId: number;
  vocation: Vocation;
  level: number;
};

/**
 * **Assumption (ground rule 4):** `hunt_monster.weight` is nullable and only one hunt declares
 * weights today. A pool with no weights at all spawns uniformly, so every entry gets the same
 * share. In a *mixed* pool the unweighted entries take the mean of the declared weights — they sit
 * at the pool's average share rather than at a bare `1`, which would silently starve them next to a
 * neighbour weighted 3. Either way every monster in the pool is counted; none is dropped.
 */
function toWeights(pool: ReadonlyArray<HuntMonsterReadModel>): number[] {
  const declared = pool
    .map((entry) => entry.weight)
    .filter((weight): weight is number => weight !== null);

  const uniform =
    declared.length === 0 ? 1 : declared.reduce((sum, weight) => sum + weight, 0) / declared.length;

  return pool.map((entry) => entry.weight ?? uniform);
}

/**
 * `fromHunt` — a target context for a spawn pool, averaged by spawn share.
 *
 * Never imports the single-monster builder (gotcha #4): the per-monster derivation both need lives
 * in `MonsterProfile`, and the read-model mapping in `target-context.util.ts`.
 */
@Injectable()
export class BuildHuntContextUseCase {
  constructor(
    @Inject(TARGET_REFERENCE_DAO) private readonly targetReferenceDao: TargetReferenceDao,
  ) {}

  async execute(input: BuildHuntContextInputType): Promise<TargetContext> {
    const hunt = await this.targetReferenceDao.findHunt(input.huntId);

    if (hunt === undefined) {
      throw new NotFoundException(`No hunt with id ${input.huntId}`);
    }

    if (hunt.monsters.length === 0) {
      throw new NotFoundException(`Hunt ${hunt.gameKey} has no spawn pool to average`);
    }

    const snapshot = await this.targetReferenceDao.findLatestMultipliers();

    if (snapshot === undefined) {
      throw new NotFoundException('No game snapshot has been seeded, so nothing scales a monster');
    }

    // The pool is trash: a hunt's stage boss is a separate target, built by the monster builder
    // under its own variant. Scaling the pool by the boss multipliers would inflate every hunt.
    const multipliers = VariantMultipliers.fromSnapshot(
      snapshot.monsterMult,
      TargetVariant.MONSTER,
    );
    const weights = toWeights(hunt.monsters);

    const weighted: WeightedProfileType[] = hunt.monsters.map((entry, index) => ({
      profile: MonsterProfile.fromStats(toMonsterStats(entry.monster), multipliers),
      weight: weights[index] ?? 1,
    }));

    const pool = MonsterProfile.average(weighted);
    const expectedFightDurationMs = toFightDuration(hunt.maxAlive, hunt.spawnMs);

    return TargetContext.create({
      kind: TargetContextKind.HUNT,
      targetKey: hunt.gameKey,
      targetName: hunt.name,
      resistances: pool.resistances,
      effectiveHp: pool.hp,
      incomingDamageMix: pool.incomingDamageMix,
      expectedFightDurationMs,
      monsterCount: hunt.maxAlive ?? 1,
      spawnCadenceMs: hunt.spawnMs ?? undefined,
      // Absent rather than derived: `glooth-cave` spawns a boss it never names, and the rule for
      // deriving one is unconfirmed (doc 12). A guess here would propagate into every planner.
      stageBossKey: hunt.bossGameKey ?? undefined,
      // The level gates which hunts a character may enter; it does not scale monster stats.
      constraints: { vocation: input.vocation, level: input.level, ownedItemKeys: [] },
      unverifiedFields: expectedFightDurationMs === undefined ? [FIGHT_DURATION] : [],
      snapshotId: snapshot.snapshotId,
    });
  }
}

/**
 * **Assumption (ground rule 4):** at a sustained clear rate the pool sits at `maxAlive` and one
 * creature dies every `spawnMs`, so any one of them lives `maxAlive × spawnMs`. That is an upper
 * bound on a fight, not a prediction — a party that out-damages the spawn rate finishes each kill
 * sooner and is capped by {@link TargetContext.maxKillsPerHour} instead. A hunt declaring neither
 * figure states the duration as unknown rather than inventing one.
 */
function toFightDuration(maxAlive: number | null, spawnMs: number | null): number | undefined {
  if (maxAlive === null || spawnMs === null) return undefined;

  return maxAlive * spawnMs;
}
