import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import { BuildCode } from '../../domain/value-object/build-code.vo';
import type { StatEntryType } from '../../domain/value-object/stat-vector.vo';
import {
  TalentAllocation,
  type TalentRanksType,
  type TalentViolationType,
} from '../../domain/value-object/talent-allocation.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_REFERENCE_DAO, type StatReferenceDao } from '../dao/stat-reference.dao';
import { TALENT_TREE_DAO, type TalentTreeDao } from '../dao/talent-tree.dao';
import { toTalentTree } from './talent-tree.mapper';

export type EvaluateTalentAllocationInputType = {
  vocation: Vocation;
  level: number;
  ranks: TalentRanksType;
};

export type TalentEvaluationType = {
  vocation: Vocation;
  level: number;
  /** One point per level. */
  budget: number;
  spent: number;
  unspent: number;
  /** Same shape a character snapshot flattens to, so the two are directly comparable. */
  stats: StatEntryType[];
  /** Paste-able in the simulator's "Carregar de um codigo" box. */
  buildCode: string;
};

/**
 * Cost, legality, stat vector and import code for a proposed allocation.
 *
 * Deliberately an endpoint rather than logic private to the tree screen: a later roadmap item
 * proposes allocations from outside and needs the API to answer *legal or not, and exactly why*, in
 * a form it can repair from. An illegal allocation therefore comes back as a 400 carrying **every**
 * violation, one per offending node — never a 500, and never a silently clamped rank.
 *
 * The tree is reached through its DAO, not through `GetTalentTreeUseCase` (gotcha #4).
 */
@Injectable()
export class EvaluateTalentAllocationUseCase {
  constructor(
    @Inject(TALENT_TREE_DAO) private readonly talentTreeDao: TalentTreeDao,
    @Inject(STAT_REFERENCE_DAO) private readonly statReferenceDao: StatReferenceDao,
  ) {}

  async execute(input: EvaluateTalentAllocationInputType): Promise<TalentEvaluationType> {
    const rows = await this.talentTreeDao.listNodes(input.vocation);
    const tree = toTalentTree(input.vocation, rows);

    const allocation = TalentAllocation.create(input.ranks);
    const validation = allocation.validateAgainst(tree, tree.budgetForLevel(input.level));

    if (!validation.isLegal) {
      throw new BadRequestException({
        message: `The allocation is not legal for a level ${input.level} ${input.vocation}`,
        violations: validation.violations as TalentViolationType[],
      });
    }

    // Every node's effects, not just the ranked ones: the vector stays dense, so a caller can
    // subtract one evaluation from another without special-casing keys this build earns none of.
    const effects = await this.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));

    return {
      vocation: input.vocation,
      level: input.level,
      budget: validation.budget,
      spent: validation.spent,
      unspent: validation.unspent,
      stats: allocation.toStatVector(effects),
      buildCode: BuildCode.fromAllocation(tree, input.level, allocation).value,
    };
  }
}
