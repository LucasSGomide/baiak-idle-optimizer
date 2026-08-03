import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import type { FilterPreset } from '../../domain/value-object/filter-preset.vo';
import {
  TalentAllocation,
  type TalentRanksType,
} from '../../domain/value-object/talent-allocation.vo';
import { TargetVariant } from '../../domain/value-object/target-variant.enum';
import { MonsterProfile } from '../../domain/value-object/monster-profile.vo';
import { TargetContextKind } from '../../domain/value-object/target-context-kind.enum';
import { FIGHT_DURATION, TargetContext } from '../../domain/value-object/target-context.vo';
import { TreeScore } from '../../domain/value-object/tree-score.vo';
import { VariantMultipliers } from '../../domain/value-object/variant-multipliers.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { FILTER_PRESET_DAO, type FilterPresetDao } from '../dao/filter-preset.dao';
import { STAT_CALIBRATION_DAO, type StatCalibrationDao } from '../dao/stat-calibration.dao';
import { STAT_REFERENCE_DAO, type StatReferenceDao } from '../dao/stat-reference.dao';
import { TALENT_TREE_DAO, type TalentTreeDao } from '../dao/talent-tree.dao';
import { TARGET_REFERENCE_DAO, type TargetReferenceDao } from '../dao/target-reference.dao';
import { toFilterPresetSet } from './filter-preset.mapper';
import { toStatCalibrationSet } from './stat-calibration.mapper';
import { toTalentTree } from './talent-tree.mapper';
import { toHuntContext, toMonsterStats } from './target-context.util';

export type ScoreTalentTreeInputType = {
  vocation: Vocation;
  level: number;
  ranks: TalentRanksType;
  /** A seeded preset key, or one of the five bare objectives. */
  filterKey: string;
  /** Optional and mutually exclusive with {@link monsterId}. */
  huntId?: number | undefined;
  /** A monster, typically a hunt's declared stage boss. Optional. */
  monsterId?: number | undefined;
};

export type TreeScoreResultType = {
  score: TreeScore;
  context: TargetContext;
  filter: FilterPreset;
  spent: number;
};

/**
 * Every node of a tree, scored for what the caller says they care about.
 *
 * Three things this does that the ladder endpoint does not:
 *
 * - **Scores the whole tree**, locked nodes included, which is what a colour gradient needs.
 * - **Takes the target as optional and explicit.** The planner screen shipped ranking against
 *   `targets[0]` — a hunt nobody picked and nobody could see. With no target the context is flat and
 *   says so; with one, resistance scaling applies exactly as it does today.
 * - **Takes a filter rather than a bare objective**, so "holy damage" is a thing a Paladin can ask
 *   for instead of the same `dps` every vocation shares.
 *
 * The target context is derived through `target-context.util.ts` and the monster path is built
 * inline — **a use case never imports another use case** (non-negotiable 2, gotcha #4), so
 * `BuildHuntContextUseCase` and `BuildMonsterContextUseCase` are not reachable from here even though
 * they answer adjacent questions.
 */
@Injectable()
export class ScoreTalentTreeUseCase {
  constructor(
    @Inject(TALENT_TREE_DAO) private readonly talentTreeDao: TalentTreeDao,
    @Inject(STAT_REFERENCE_DAO) private readonly statReferenceDao: StatReferenceDao,
    @Inject(TARGET_REFERENCE_DAO) private readonly targetReferenceDao: TargetReferenceDao,
    @Inject(STAT_CALIBRATION_DAO) private readonly statCalibrationDao: StatCalibrationDao,
    @Inject(FILTER_PRESET_DAO) private readonly filterPresetDao: FilterPresetDao,
  ) {}

  async execute(input: ScoreTalentTreeInputType): Promise<TreeScoreResultType> {
    if (input.huntId !== undefined && input.monsterId !== undefined) {
      throw new BadRequestException('Pick a hunt or a monster, not both');
    }

    const rows = await this.talentTreeDao.listNodes(input.vocation);
    const tree = toTalentTree(input.vocation, rows);

    const allocation = TalentAllocation.create(input.ranks);
    const validation = allocation.validateAgainst(tree, tree.budgetForLevel(input.level));

    /**
     * **An illegal allocation is scored, not refused** — unlike the ladder, which still refuses.
     *
     * The two reads want different things from legality. "What is the best next point" is
     * meaningless from a base the game would reject, so `BuildMarginalLadderUseCase` stops. A colour
     * gradient is a description of the tree, and every term in it — the stat delta one rank buys,
     * the incremental rank cost, the cheapest unmet prerequisite chain — is well defined whether or
     * not the build as a whole is legal.
     *
     * Refusing cost a real user their screen: a Paladin loaded from their own character holds
     * `p_blessed` with no `p_ward`, which the client's own node data says is impossible. Whether
     * that is a lossy capture, a respec the game allowed, or a `req` the game does not enforce, the
     * planner cannot be the thing that decides — and a build you imported from yourself must still
     * be readable. The violation is reported by `/evaluation`, which is where it belongs; hiding the
     * gradient as well told the user nothing and looked like the filter had no opinion.
     */
    const filter = await this.resolveFilter(input);
    const context = await this.resolveContext(input);
    const effects = await this.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));
    // Empty before the calibration is seeded, and the score falls back to the hand-written weights.
    const calibrations = toStatCalibrationSet(await this.statCalibrationDao.listCalibrations());

    return {
      score: TreeScore.forAllocation({
        tree,
        allocation,
        effects,
        preset: filter,
        context,
        budgetRemaining: validation.unspent,
        weighting: { calibrations, vocation: input.vocation },
      }),
      context,
      filter,
      spent: validation.spent,
    };
  }

  private async resolveFilter(input: ScoreTalentTreeInputType): Promise<FilterPreset> {
    const presets = toFilterPresetSet(await this.filterPresetDao.listPresets());
    const filter = presets.find(input.filterKey, input.vocation);

    // A 400 rather than a 404: `filterKey` is a request field whose value is wrong, not a resource
    // the caller navigated to. An unknown hunt or monster id stays a 404, matching the ladder.
    if (filter === undefined) {
      throw new BadRequestException(
        `No filter "${input.filterKey}" for ${input.vocation} — list them at /talents/filters/${input.vocation}`,
      );
    }

    return filter;
  }

  private async resolveContext(input: ScoreTalentTreeInputType): Promise<TargetContext> {
    const constraints = { vocation: input.vocation, level: input.level, ownedItemKeys: [] };

    if (input.huntId === undefined && input.monsterId === undefined) {
      return TargetContext.untargeted(constraints);
    }

    const snapshot = await this.targetReferenceDao.findLatestMultipliers();

    if (snapshot === undefined) {
      throw new NotFoundException('No game snapshot has been seeded, so nothing scales a monster');
    }

    if (input.huntId !== undefined) {
      const hunt = await this.targetReferenceDao.findHunt(input.huntId);

      if (hunt === undefined) {
        throw new NotFoundException(`No hunt with id ${input.huntId}`);
      }

      if (hunt.monsters.length === 0) {
        throw new NotFoundException(`Hunt ${hunt.gameKey} has no spawn pool to average`);
      }

      return toHuntContext(hunt, snapshot, input.vocation, input.level);
    }

    const monster = await this.targetReferenceDao.findMonster(input.monsterId as number);

    if (monster === undefined) {
      throw new NotFoundException(`No monster with id ${input.monsterId}`);
    }

    // A stage boss is the wave headliner; boss stat derivation is unresolved (roadmap 12), so the
    // fields the multipliers land on are named unverified rather than presented as measured.
    const multipliers = VariantMultipliers.fromSnapshot(
      snapshot.monsterMult,
      TargetVariant.STAGE_BOSS,
    );
    const profile = MonsterProfile.fromStats(toMonsterStats(monster), multipliers);

    return TargetContext.create({
      kind: TargetContextKind.STAGE_BOSS,
      targetKey: monster.gameKey,
      targetName: monster.name,
      resistances: profile.resistances,
      effectiveHp: profile.hp,
      incomingDamageMix: profile.incomingDamageMix,
      expectedFightDurationMs: undefined,
      monsterCount: 1,
      spawnCadenceMs: undefined,
      stageBossKey: undefined,
      constraints,
      unverifiedFields: [FIGHT_DURATION, 'effectiveHp', 'incomingDamageMix'],
      snapshotId: snapshot.snapshotId,
    });
  }
}
