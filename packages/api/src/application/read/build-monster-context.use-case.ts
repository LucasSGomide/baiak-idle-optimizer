import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { TARGET_REFERENCE_DAO, type TargetReferenceDao } from '../dao/target-reference.dao';
import { MonsterProfile } from '../../domain/value-object/monster-profile.vo';
import { TargetContextKind } from '../../domain/value-object/target-context-kind.enum';
import { TargetVariant } from '../../domain/value-object/target-variant.enum';
import { VariantMultipliers } from '../../domain/value-object/variant-multipliers.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { FIGHT_DURATION, TargetContext } from '../../domain/value-object/target-context.vo';
import { toMonsterStats } from './target-context.util';

export type BuildMonsterContextInputType = {
  monsterId: number;
  variant: TargetVariant;
  vocation: Vocation;
  level: number;
};

/**
 * The variant decides the kind. A boss fought on its own is a boss run; a stage boss is the wave
 * headliner; anything else is ordinary hunt trash, which is the only kind whose numbers doc 12 does
 * not put in question.
 */
const KIND_BY_VARIANT: Record<TargetVariant, TargetContextKind> = {
  [TargetVariant.MONSTER]: TargetContextKind.HUNT,
  [TargetVariant.BOSS]: TargetContextKind.BOSS_RUN,
  [TargetVariant.STAGE_BOSS]: TargetContextKind.STAGE_BOSS,
};

/**
 * Boss stat derivation is unresolved (doc 12): the multipliers are applied, and the fields they
 * land on are reported unverified rather than presented as measured. Trash carries no such doubt.
 */
const UNVERIFIED_BY_VARIANT: Record<TargetVariant, ReadonlyArray<string>> = {
  [TargetVariant.MONSTER]: [],
  [TargetVariant.BOSS]: ['effectiveHp', 'incomingDamageMix'],
  [TargetVariant.STAGE_BOSS]: ['effectiveHp', 'incomingDamageMix'],
};

/**
 * `fromMonster` — a target context for one creature, scaled by the server's variant multipliers.
 *
 * The multipliers are read from the capture's `game_snapshot` rather than hardcoded, so the day the
 * server retunes, the next seeded snapshot changes every context without a code change.
 */
@Injectable()
export class BuildMonsterContextUseCase {
  constructor(
    @Inject(TARGET_REFERENCE_DAO) private readonly targetReferenceDao: TargetReferenceDao,
  ) {}

  async execute(input: BuildMonsterContextInputType): Promise<TargetContext> {
    const monster = await this.targetReferenceDao.findMonster(input.monsterId);

    if (monster === undefined) {
      throw new NotFoundException(`No monster with id ${input.monsterId}`);
    }

    const snapshot = await this.targetReferenceDao.findLatestMultipliers();

    if (snapshot === undefined) {
      throw new NotFoundException('No game snapshot has been seeded, so nothing scales a monster');
    }

    const multipliers = VariantMultipliers.fromSnapshot(snapshot.monsterMult, input.variant);
    const profile = MonsterProfile.fromStats(toMonsterStats(monster), multipliers);

    return TargetContext.create({
      kind: KIND_BY_VARIANT[input.variant],
      targetKey: monster.gameKey,
      targetName: monster.name,
      resistances: profile.resistances,
      effectiveHp: profile.hp,
      incomingDamageMix: profile.incomingDamageMix,
      // A lone creature has no spawn cadence to read a kill rate off, and no planner has supplied a
      // character DPS to divide its HP by — so the duration is stated as unknown, not invented.
      expectedFightDurationMs: undefined,
      monsterCount: 1,
      spawnCadenceMs: undefined,
      stageBossKey: undefined,
      constraints: { vocation: input.vocation, level: input.level, ownedItemKeys: [] },
      unverifiedFields: [FIGHT_DURATION, ...UNVERIFIED_BY_VARIANT[input.variant]],
      snapshotId: snapshot.snapshotId,
    });
  }
}
