import type { Element } from '../../domain/value-object/element.enum';
import {
  MonsterProfile,
  type MonsterStatsType,
  type WeightedProfileType,
} from '../../domain/value-object/monster-profile.vo';
import { TargetContextKind } from '../../domain/value-object/target-context-kind.enum';
import { TargetVariant } from '../../domain/value-object/target-variant.enum';
import {
  FIGHT_DURATION,
  TargetContext,
  type ElementProfileType,
} from '../../domain/value-object/target-context.vo';
import { VariantMultipliers } from '../../domain/value-object/variant-multipliers.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import type {
  HuntMonsterReadModel,
  HuntReadModel,
  MonsterReadModel,
  SnapshotMultipliersReadModel,
} from '../dao/target-reference.dao';

/**
 * Read model → the domain's per-monster shape. Both context builders need it and neither may import
 * the other (gotcha #4), so it lives here rather than on either use case.
 */

export function toResistanceProfile(resists: MonsterReadModel['resists']): ElementProfileType {
  return Object.fromEntries(resists.map((resist) => [resist.element, resist.value])) as Record<
    Element,
    number
  >;
}

/**
 * `monster_resist` already holds the merged result of the client's `BASE`/`OVERRIDE` tables with
 * `OVERRIDE` winning — settled empirically (earth landed for 1.7M damage across 2,115 hits on a
 * monster `BASE` records as immune), and `resist_conflict` keeps what the merge discarded. Reading
 * the merged row is what honours that: a `BASE` immunity is never absolute here.
 */
export function toMonsterStats(monster: MonsterReadModel): MonsterStatsType {
  return {
    hp: monster.hp,
    exp: monster.exp,
    dmgMin: monster.dmgMin ?? undefined,
    dmgMax: monster.dmgMax ?? undefined,
    abilities: monster.abilities,
    resistances: toResistanceProfile(monster.resists),
  };
}

/**
 * **Assumption (ground rule 4):** `hunt_monster.weight` is nullable and only one hunt declares
 * weights today. A pool with no weights at all spawns uniformly, so every entry gets the same
 * share. In a *mixed* pool the unweighted entries take the mean of the declared weights — they sit
 * at the pool's average share rather than at a bare `1`, which would silently starve them next to a
 * neighbour weighted 3. Either way every monster in the pool is counted; none is dropped.
 */
export function toWeights(pool: ReadonlyArray<HuntMonsterReadModel>): number[] {
  const declared = pool
    .map((entry) => entry.weight)
    .filter((weight): weight is number => weight !== null);

  const uniform =
    declared.length === 0 ? 1 : declared.reduce((sum, weight) => sum + weight, 0) / declared.length;

  return pool.map((entry) => entry.weight ?? uniform);
}

/**
 * **Assumption (ground rule 4):** at a sustained clear rate the pool sits at `maxAlive` and one
 * creature dies every `spawnMs`, so any one of them lives `maxAlive × spawnMs`. That is an upper
 * bound on a fight, not a prediction — a party that out-damages the spawn rate finishes each kill
 * sooner and is capped by `TargetContext.maxKillsPerHour` instead. A hunt declaring neither figure
 * states the duration as unknown rather than inventing one.
 */
export function toFightDuration(
  maxAlive: number | null,
  spawnMs: number | null,
): number | undefined {
  if (maxAlive === null || spawnMs === null) return undefined;

  return maxAlive * spawnMs;
}

/**
 * A hunt's spawn pool as one averaged target context.
 *
 * Lives here rather than on `BuildHuntContextUseCase` because the marginal ladder needs the same
 * derivation and a use case may never import another one (gotcha #4). Both callers get the identical
 * context, which is what keeps a ladder's target and the screen's target the same thing.
 */
export function toHuntContext(
  hunt: HuntReadModel,
  snapshot: SnapshotMultipliersReadModel,
  vocation: Vocation,
  level: number,
): TargetContext {
  // The pool is trash: a hunt's stage boss is a separate target, built by the monster builder
  // under its own variant. Scaling the pool by the boss multipliers would inflate every hunt.
  const multipliers = VariantMultipliers.fromSnapshot(snapshot.monsterMult, TargetVariant.MONSTER);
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
    constraints: { vocation, level, ownedItemKeys: [] },
    unverifiedFields: expectedFightDurationMs === undefined ? [FIGHT_DURATION] : [],
    snapshotId: snapshot.snapshotId,
  });
}
