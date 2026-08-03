import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FilterPreset } from '../../../domain/value-object/filter-preset.vo';
import { NodeAffordability } from '../../../domain/value-object/node-affordability.enum';
import { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { ScoreTier } from '../../../domain/value-object/score-tier.enum';
import { SpecialUnratedReason } from '../../../domain/value-object/special-unrated-reason.enum';
import { TargetContext } from '../../../domain/value-object/target-context.vo';
import { TreeScore, type NodeScoreType } from '../../../domain/value-object/tree-score.vo';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import { toTreeScoreResponse } from './talent.mapper';

function makeNode(overrides: Partial<NodeScoreType> = {}): NodeScoreType {
  return {
    nodeGameKey: 'p_crusader',
    nodeName: 'Crusader',
    heldRank: 3,
    nextRank: 4,
    pointCost: 12,
    unlockCost: 4,
    pathCost: 16,
    statDelta: [],
    statScore: 0.42,
    statTier: ScoreTier.STRONG,
    statIntensity: 0.8,
    specialScore: undefined,
    specialTier: undefined,
    specialIntensity: undefined,
    specialUnratedReason: undefined,
    affordability: NodeAffordability.AFFORDABLE,
    ...overrides,
  };
}

function makeSut(nodes: NodeScoreType[] = [makeNode()]) {
  const filter = FilterPreset.create({
    key: 'paladin_holy',
    vocation: Vocation.PALADIN,
    name: 'Holy damage',
    description: 'Holy damage and the spell power behind it',
    objective: PlannerObjective.DPS,
    emphasis: { dmg_holy: 1 },
  });

  const context = TargetContext.untargeted({
    vocation: Vocation.PALADIN,
    level: 300,
    ownedItemKeys: [],
  });

  return {
    result: {
      score: TreeScore.create({
        filterKey: filter.key,
        budgetRemaining: 172,
        nodes,
        unverifiedFields: ['damageModel'],
        calibratedFields: ['atkPct'],
      }),
      context,
      filter,
      spent: 128,
    },
  };
}

describe('toTreeScoreResponse', () => {
  it('should carry the filter, the target and the point accounting', () => {
    const { result } = makeSut();

    const dto = toTreeScoreResponse(result);

    expect(dto.filterKey).toBe('paladin_holy');
    expect(dto.filterName).toBe('Holy damage');
    expect(dto.targetName).toBe('No target');
    expect(dto.spent).toBe(128);
    expect(dto.budgetRemaining).toBe(172);
  });

  it('should map an unrated score to an explicit null rather than dropping the key', () => {
    const { result } = makeSut([makeNode({ statScore: undefined, statTier: undefined })]);

    const dto = toTreeScoreResponse(result);
    const [node] = dto.nodes;

    // JSON drops an undefined key, and a missing score would read as a client bug. Null is the API
    // saying *unrated*, which the screen renders differently from a low band.
    expect(node).toHaveProperty('statScore', null);
    expect(node).toHaveProperty('statTier', null);
  });

  it('should keep the two scales in separate fields and expose no sum of them', () => {
    const { result } = makeSut([
      makeNode({
        statScore: 0.42,
        statTier: ScoreTier.STRONG,
        specialScore: 1.2,
        specialTier: ScoreTier.EXCELLENT,
      }),
    ]);

    const dto = toTreeScoreResponse(result);
    const [node] = dto.nodes;

    expect(node?.statScore).toBe(0.42);
    expect(node?.specialScore).toBe(1.2);
    expect(Object.values(node ?? {})).not.toContain(1.62);
  });

  it('should carry the reason a special node is unrated', () => {
    const { result } = makeSut([
      makeNode({
        statScore: undefined,
        statTier: undefined,
        specialUnratedReason: SpecialUnratedReason.UNDOCUMENTED,
      }),
    ]);

    const dto = toTreeScoreResponse(result);

    expect(dto.nodes[0]?.specialUnratedReason).toBe(SpecialUnratedReason.UNDOCUMENTED);
  });

  it('should map a maxed node’s absent next rank to null', () => {
    const { result } = makeSut([
      makeNode({ nextRank: undefined, affordability: NodeAffordability.MAXED }),
    ]);

    const dto = toTreeScoreResponse(result);

    expect(dto.nodes[0]).toHaveProperty('nextRank', null);
    expect(dto.nodes[0]?.affordability).toBe(NodeAffordability.MAXED);
  });

  it('should carry the path accounting each node was scored on', () => {
    const { result } = makeSut();

    const [node] = toTreeScoreResponse(result).nodes;

    expect(node?.pointCost).toBe(12);
    expect(node?.unlockCost).toBe(4);
    expect(node?.pathCost).toBe(16);
  });

  it('should reach nothing into the domain value object beyond its getters', () => {
    // The controller hands the mapper a result and reads a DTO back; nothing in between touches
    // `props` or reconstructs a score. A crude grep, deliberately — the rule is absolute.
    const source = readFileSync(join(__dirname, 'talent.mapper.ts'), 'utf8');

    expect(source).not.toMatch(/\.props\b/);
  });
});
