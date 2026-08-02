import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { MarginalLadder } from '../../domain/value-object/marginal-ladder.vo';
import type { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import {
  TalentAllocation,
  type TalentRanksType,
} from '../../domain/value-object/talent-allocation.vo';
import type { TargetContext } from '../../domain/value-object/target-context.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_CALIBRATION_DAO, type StatCalibrationDao } from '../dao/stat-calibration.dao';
import { STAT_REFERENCE_DAO, type StatReferenceDao } from '../dao/stat-reference.dao';
import { TALENT_TREE_DAO, type TalentTreeDao } from '../dao/talent-tree.dao';
import { TARGET_REFERENCE_DAO, type TargetReferenceDao } from '../dao/target-reference.dao';
import { toHuntContext } from './target-context.util';
import { toStatCalibrationSet } from './stat-calibration.mapper';
import { toTalentTree } from './talent-tree.mapper';

export type BuildMarginalLadderInputType = {
  vocation: Vocation;
  level: number;
  ranks: TalentRanksType;
  objective: PlannerObjective;
  huntId: number;
};

export type MarginalLadderResultType = {
  ladder: MarginalLadder;
  context: TargetContext;
  spent: number;
};

/**
 * Ranks every legal next talent point for a held allocation against a hunt.
 *
 * The target context is derived through `target-context.util.ts`, **not** through
 * `BuildHuntContextUseCase` — a use case never imports another (gotcha #4), and sharing the
 * derivation is what keeps the ladder's target identical to the one the planner screen shows.
 *
 * An illegal allocation is refused rather than ranked: there is no sensible "next point" for a build
 * the game would not accept, and silently ranking from a broken base would hide the real problem.
 */
@Injectable()
export class BuildMarginalLadderUseCase {
  constructor(
    @Inject(TALENT_TREE_DAO) private readonly talentTreeDao: TalentTreeDao,
    @Inject(STAT_REFERENCE_DAO) private readonly statReferenceDao: StatReferenceDao,
    @Inject(TARGET_REFERENCE_DAO) private readonly targetReferenceDao: TargetReferenceDao,
    @Inject(STAT_CALIBRATION_DAO) private readonly statCalibrationDao: StatCalibrationDao,
  ) {}

  async execute(input: BuildMarginalLadderInputType): Promise<MarginalLadderResultType> {
    const rows = await this.talentTreeDao.listNodes(input.vocation);
    const tree = toTalentTree(input.vocation, rows);

    const allocation = TalentAllocation.create(input.ranks);
    const validation = allocation.validateAgainst(tree, tree.budgetForLevel(input.level));

    if (!validation.isLegal) {
      throw new NotFoundException(
        `Cannot rank the next point from an illegal allocation — evaluate it first`,
      );
    }

    const context = await this.huntContext(input);
    const effects = await this.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));
    // Empty before the calibration is seeded, and the ladder falls back to the hand-written weights
    // — a partial calibration is usable, so this never gates the endpoint.
    const calibrations = toStatCalibrationSet(await this.statCalibrationDao.listCalibrations());

    return {
      ladder: MarginalLadder.forAllocation({
        tree,
        allocation,
        effects,
        objective: input.objective,
        context,
        budgetRemaining: validation.unspent,
        // Which tree this is, so a stat measured to differ by holder is priced for the right one.
        vocation: input.vocation,
        calibrations,
      }),
      context,
      spent: validation.spent,
    };
  }

  private async huntContext(input: BuildMarginalLadderInputType): Promise<TargetContext> {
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
