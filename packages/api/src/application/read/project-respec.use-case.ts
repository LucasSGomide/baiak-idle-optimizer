import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import { RespecProjection } from '../../domain/value-object/respec-projection.vo';
import {
  TalentAllocation,
  type TalentRanksType,
  type TalentViolationType,
} from '../../domain/value-object/talent-allocation.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_REFERENCE_DAO, type StatReferenceDao } from '../dao/stat-reference.dao';
import { TALENT_TREE_DAO, type TalentTreeDao } from '../dao/talent-tree.dao';
import { toTalentTree } from './talent-tree.mapper';

export type ProjectRespecInputType = {
  vocation: Vocation;
  level: number;
  currentRanks: TalentRanksType;
  proposedRanks: TalentRanksType;
};

/**
 * What a respec would change: the point accounting and the per-stat delta between the build held
 * today and the one proposed.
 *
 * The **proposed** allocation is validated against the level budget before anything is projected —
 * an illegal proposal is rejected, not projected, because a diff against a build the game would
 * refuse is a number nobody can act on. The **current** allocation is deliberately not validated
 * the same way: it is what the character already has, and the game already accepted it.
 */
@Injectable()
export class ProjectRespecUseCase {
  constructor(
    @Inject(TALENT_TREE_DAO) private readonly talentTreeDao: TalentTreeDao,
    @Inject(STAT_REFERENCE_DAO) private readonly statReferenceDao: StatReferenceDao,
  ) {}

  async execute(input: ProjectRespecInputType): Promise<RespecProjection> {
    const rows = await this.talentTreeDao.listNodes(input.vocation);
    const tree = toTalentTree(input.vocation, rows);
    const budget = tree.budgetForLevel(input.level);

    const proposed = TalentAllocation.create(input.proposedRanks);
    const validation = proposed.validateAgainst(tree, budget);

    if (!validation.isLegal) {
      throw new BadRequestException({
        message: `The proposed allocation is not legal for a level ${input.level} ${input.vocation}`,
        violations: validation.violations as TalentViolationType[],
      });
    }

    // Every node's effects, so both vectors are built over the same key set and the delta lines up.
    const effects = await this.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));

    return RespecProjection.between({
      tree,
      current: TalentAllocation.create(input.currentRanks),
      proposed,
      effects,
      budget,
    });
  }
}
