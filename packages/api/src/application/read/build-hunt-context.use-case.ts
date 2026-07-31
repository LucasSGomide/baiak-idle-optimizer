import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import type { TargetContext } from '../../domain/value-object/target-context.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { TARGET_REFERENCE_DAO, type TargetReferenceDao } from '../dao/target-reference.dao';
import { toHuntContext } from './target-context.util';

export type BuildHuntContextInputType = {
  huntId: number;
  vocation: Vocation;
  level: number;
};

/**
 * `fromHunt` — a target context for a spawn pool, averaged by spawn share.
 *
 * Never imports the single-monster builder (gotcha #4): the per-monster derivation both need lives
 * in `MonsterProfile`, and the pool averaging plus read-model mapping in `target-context.util.ts` —
 * which the marginal ladder also calls, for the same reason.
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

    return toHuntContext(hunt, snapshot, input.vocation, input.level);
  }
}
