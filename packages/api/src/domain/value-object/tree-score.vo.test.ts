import { BadRequestException } from '@nestjs/common';

import { FilterPreset } from './filter-preset.vo';
import { MarginalLadder } from './marginal-ladder.vo';
import { NodeAffordability } from './node-affordability.enum';
import { DAMAGE_MODEL } from './objective-weighting.vo';
import { PlannerObjective } from './planner-objective.enum';
import { ScoreTier } from './score-tier.enum';
import { EXECUTE_WINDOW } from './special-effect-scoring.vo';
import { SpecialUnratedReason } from './special-unrated-reason.enum';
import type { TalentEffectType } from './stat-vector.vo';
import { TalentAllocation, type TalentRanksType } from './talent-allocation.vo';
import { TalentNodeKind } from './talent-node-kind.enum';
import { TalentNode, type TalentNodePropsType } from './talent-node.vo';
import { TalentTree } from './talent-tree.vo';
import { mockTargetContextProps } from './target-context.mock';
import { TargetContext } from './target-context.vo';
import { TreeScore } from './tree-score.vo';
import { Vocation } from './vocation.enum';

/**
 * A tree shaped around the case the ladder cannot express: `p_caldera` is worth having and sits
 * behind two prerequisites the filter values at **nothing**, one cheap and one expensive. Greedy
 * never opens it; path cost prices it through the cheap branch.
 *
 * `p_deep` sits one further tier down, so the chain has to be transitive to price it at all.
 */
const NODE_PROPS: TalentNodePropsType[] = [
  {
    gameKey: 'p_might',
    name: 'Might',
    kind: TalentNodeKind.SMALL,
    cost: 1,
    maxRank: 10,
    requires: [],
  },
  {
    gameKey: 'p_leech',
    name: 'Leech',
    kind: TalentNodeKind.SMALL,
    cost: 2,
    maxRank: 5,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_pace',
    name: 'Pace',
    kind: TalentNodeKind.SMALL,
    cost: 7,
    maxRank: 5,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_caldera',
    name: 'Divine Caldera',
    kind: TalentNodeKind.NOTABLE,
    cost: 40,
    maxRank: 1,
    requires: ['p_leech', 'p_pace'],
  },
  {
    gameKey: 'p_deep',
    name: 'Deep Cut',
    kind: TalentNodeKind.SMALL,
    cost: 5,
    maxRank: 3,
    requires: ['p_caldera'],
  },
];

const EFFECTS: TalentEffectType[] = [
  { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
  { nodeGameKey: 'p_leech', effectKey: 'lifeLeech', value: 1, isPerRank: true },
  { nodeGameKey: 'p_pace', effectKey: 'expPct', value: 2, isPerRank: true },
  { nodeGameKey: 'p_caldera', effectKey: 'dmg_holy', value: 20, isPerRank: false },
  { nodeGameKey: 'p_deep', effectKey: 'dmg_physical', value: 1, isPerRank: true },
];

function makeSut(
  overrides: {
    ranks?: TalentRanksType;
    budgetRemaining?: number;
    emphasis?: Record<string, number>;
  } = {},
) {
  const tree = TalentTree.create({
    vocation: Vocation.PALADIN,
    nodes: NODE_PROPS.map((props) => TalentNode.create(props)),
  });

  // A DPS filter: `lifeLeech` and `expPct` are worth nothing under it, which is exactly what makes
  // the two prerequisites invisible to a per-node greedy ranking.
  const preset = FilterPreset.create({
    key: 'paladin_holy',
    vocation: Vocation.PALADIN,
    name: 'Holy damage',
    description: 'Holy damage and the attack behind it',
    objective: PlannerObjective.DPS,
    emphasis: overrides.emphasis ?? { dmg_holy: 1, dmg_physical: 1, atkPct: 1 },
  });

  const sut = TreeScore.forAllocation({
    tree,
    allocation: TalentAllocation.create(overrides.ranks ?? {}),
    effects: EFFECTS,
    preset,
    context: TargetContext.create(mockTargetContextProps()),
    budgetRemaining: overrides.budgetRemaining ?? 1000,
  });

  return { sut, tree, preset };
}

describe('TreeScore', () => {
  describe('coverage', () => {
    it('should score every node of the tree, locked and maxed ones included', () => {
      const { sut } = makeSut({ ranks: { p_might: 10 } });

      expect(sut.nodes).toHaveLength(NODE_PROPS.length);
      expect(sut.findNode('p_caldera')).toBeDefined();
      expect(sut.findNode('p_deep')).toBeDefined();
    });

    it('should keep a maxed node in the tree with no next point to price', () => {
      const { sut } = makeSut({ ranks: { p_might: 10 } });

      const might = sut.findNode('p_might');

      expect(might?.nextRank).toBeUndefined();
      expect(might?.pointCost).toBe(0);
      expect(might?.statScore).toBeUndefined();
      expect(might?.affordability).toBe(NodeAffordability.MAXED);
    });
  });

  describe('path cost', () => {
    it('should price an already-open node at its incremental rank cost alone', () => {
      const { sut } = makeSut({ ranks: { p_might: 3 } });

      const might = sut.findNode('p_might');

      // Rank 4 of a cost-1 small: `costAtRank(4) − costAtRank(3)` = 10 − 6 = 4, never the flat 1.
      expect(might?.unlockCost).toBe(0);
      expect(might?.pointCost).toBe(4);
      expect(might?.pathCost).toBe(4);
    });

    it('should agree with the marginal ladder on a node whose prerequisites are met', () => {
      const ranks = { p_might: 2 };
      const { sut, tree, preset } = makeSut({ ranks });

      const ladder = MarginalLadder.forAllocation({
        tree,
        allocation: TalentAllocation.create(ranks),
        effects: EFFECTS,
        objective: preset.objective,
        context: TargetContext.create(mockTargetContextProps()),
        budgetRemaining: 1000,
      });

      const fromLadder = ladder.entries.find((entry) => entry.nodeGameKey === 'p_might');

      expect(sut.findNode('p_might')?.statScore).toBeCloseTo(fromLadder?.scorePerPoint ?? 0);
    });

    it('should take the cheaper of two ANY-of branches when unlocking', () => {
      const { sut } = makeSut({ ranks: { p_might: 1 } });

      // `p_caldera` needs `p_leech` (cost 2) or `p_pace` (cost 7); both are open once Might is held.
      expect(sut.findNode('p_caldera')?.unlockCost).toBe(2);
      expect(sut.findNode('p_caldera')?.pathCost).toBe(42);
    });

    it('should price an unlock at one rank of a prerequisite, not at its full cost', () => {
      const { sut } = makeSut({ ranks: { p_might: 1 } });

      // `p_leech` maxes at 5 for 30 points. Unlocking needs rank 1, which is 2.
      expect(sut.findNode('p_caldera')?.unlockCost).toBe(2);
    });

    it('should walk the chain transitively when a prerequisite is itself locked', () => {
      const { sut } = makeSut();

      // Nothing held: `p_caldera` needs `p_leech` (2), which needs `p_might` (1) → 3.
      expect(sut.findNode('p_caldera')?.unlockCost).toBe(3);
      // `p_deep` needs `p_caldera` at rank 1 (40) plus that whole chain (3) → 43, plus its own 5.
      expect(sut.findNode('p_deep')?.unlockCost).toBe(43);
      expect(sut.findNode('p_deep')?.pathCost).toBe(48);
    });

    it('should charge nothing to unlock a node whose prerequisite is already ranked', () => {
      const { sut } = makeSut({ ranks: { p_might: 1, p_pace: 1 } });

      expect(sut.findNode('p_caldera')?.unlockCost).toBe(0);
      expect(sut.findNode('p_caldera')?.pathCost).toBe(40);
    });
  });

  describe('the case per-node greedy cannot reach', () => {
    it('should score a valuable node sitting behind two zero-weighted prerequisites', () => {
      const { sut } = makeSut();

      // `p_leech` and `p_pace` are both worth nothing under a DPS filter, so a greedy ranking never
      // opens `p_caldera` at all. Path cost reaches it — this is the Divine Caldera case.
      expect(sut.findNode('p_leech')?.statScore).toBeUndefined();
      expect(sut.findNode('p_pace')?.statScore).toBeUndefined();
      expect(sut.findNode('p_caldera')?.statScore).toBeGreaterThan(0);
    });

    it('should still rank a deeper node through a worthless gateway', () => {
      const { sut } = makeSut();

      expect(sut.findNode('p_deep')?.statScore).toBeGreaterThan(0);
    });
  });

  describe('unrated is not zero', () => {
    it('should leave a node no weight touches unrated rather than scored at nothing', () => {
      const { sut } = makeSut();

      const leech = sut.findNode('p_leech');

      expect(leech?.statScore).toBeUndefined();
      expect(leech?.statTier).toBeUndefined();
    });

    it('should give every scored node a tier and no unscored node one', () => {
      const { sut } = makeSut();

      for (const node of sut.nodes) {
        expect(node.statTier === undefined).toBe(node.statScore === undefined);
      }
    });

    it('should band the best-scoring node at the top tier', () => {
      const { sut } = makeSut();

      const best = [...sut.nodes]
        .filter((node) => node.statScore !== undefined)
        .sort((left, right) => (right.statScore ?? 0) - (left.statScore ?? 0))[0];

      expect(best?.statTier).toBe(ScoreTier.EXCELLENT);
    });

    it('should never give a higher-scoring node a worse tier than a lower-scoring one', () => {
      const { sut } = makeSut();
      const order = [
        ScoreTier.NEGLIGIBLE,
        ScoreTier.WEAK,
        ScoreTier.FAIR,
        ScoreTier.STRONG,
        ScoreTier.EXCELLENT,
      ];
      const scored = sut.nodes.filter((node) => node.statScore !== undefined);

      for (const left of scored) {
        for (const right of scored) {
          if ((left.statScore ?? 0) <= (right.statScore ?? 0)) continue;

          expect(order.indexOf(left.statTier as ScoreTier)).toBeGreaterThanOrEqual(
            order.indexOf(right.statTier as ScoreTier),
          );
        }
      }
    });
  });

  describe('affordability', () => {
    it('should call an open node within budget affordable', () => {
      const { sut } = makeSut({ ranks: { p_might: 1 } });

      expect(sut.findNode('p_might')?.affordability).toBe(NodeAffordability.AFFORDABLE);
    });

    it('should call a node with unmet prerequisites locked while its path still fits', () => {
      const { sut } = makeSut();

      expect(sut.findNode('p_caldera')?.affordability).toBe(NodeAffordability.LOCKED);
    });

    it('should call a node unaffordable when its whole path costs more than the points left', () => {
      const { sut } = makeSut({ budgetRemaining: 10 });

      expect(sut.findNode('p_caldera')?.affordability).toBe(NodeAffordability.UNAFFORDABLE);
    });

    it('should report affordability independently of the score', () => {
      const { sut } = makeSut({ budgetRemaining: 10 });
      const caldera = sut.findNode('p_caldera');

      // Top of the tree by score, and still out of reach. Colour cannot carry this.
      expect(caldera?.statScore).toBeGreaterThan(0);
      expect(caldera?.affordability).toBe(NodeAffordability.UNAFFORDABLE);
    });
  });

  describe('honesty about the model', () => {
    it('should always name the damage model as unverified', () => {
      const { sut } = makeSut();

      expect(sut.unverifiedFields).toContain(DAMAGE_MODEL);
    });

    it('should name an unverified stat key the ranking actually leaned on', () => {
      const { sut } = makeSut({ emphasis: { atkPct: 1 } });

      expect(sut.unverifiedFields).toContain('atkPct');
    });

    it('should refuse to leave a node unrated while naming nothing as unverified', () => {
      expect(() =>
        TreeScore.create({
          filterKey: 'paladin_holy',
          budgetRemaining: 10,
          nodes: [
            {
              nodeGameKey: 'p_might',
              nodeName: 'Might',
              heldRank: 0,
              nextRank: 1,
              pointCost: 1,
              unlockCost: 0,
              pathCost: 1,
              statDelta: [],
              statScore: undefined,
              statTier: undefined,
              statIntensity: undefined,
              specialScore: undefined,
              specialTier: undefined,
              specialIntensity: undefined,
              specialUnratedReason: undefined,
              affordability: NodeAffordability.AFFORDABLE,
            },
          ],
          unverifiedFields: [],
          calibratedFields: [],
        }),
      ).toThrow(BadRequestException);
    });

    it('should never sum a special effect into the additive scale', () => {
      const tree = TalentTree.create({
        vocation: Vocation.PALADIN,
        nodes: [
          TalentNode.create({
            gameKey: 'p_dodge',
            name: 'Dodge',
            kind: TalentNodeKind.NOTABLE,
            cost: 10,
            maxRank: 1,
            requires: [],
          }),
        ],
      });

      const sut = TreeScore.forAllocation({
        tree,
        allocation: TalentAllocation.create({}),
        effects: [
          { nodeGameKey: 'p_dodge', effectKey: 'special_dodge', value: 5, isPerRank: false },
        ],
        preset: FilterPreset.create({
          key: 'monk_avoidance',
          vocation: Vocation.MONK,
          name: 'Avoidance',
          description: 'Not being hit at all',
          objective: PlannerObjective.EHP,
          emphasis: { special_dodge: 1 },
        }),
        context: TargetContext.create(mockTargetContextProps()),
        budgetRemaining: 100,
      });

      // The blue scale is a separate slice; nothing measured converts a special into a stat point,
      // so it must not appear in the green number at all.
      expect(sut.findNode('p_dodge')?.statScore).toBeUndefined();
    });
  });

  describe('the blue scale', () => {
    function makeSpecialSut(
      effectKey: string,
      value: number,
      options: {
        emphasis?: Record<string, number>;
        objective?: PlannerObjective;
        monsterCount?: number;
      } = {},
    ) {
      const tree = TalentTree.create({
        vocation: Vocation.KNIGHT,
        nodes: [
          TalentNode.create({
            gameKey: 'k_special',
            name: 'A special node',
            kind: TalentNodeKind.NOTABLE,
            cost: 10,
            maxRank: 1,
            requires: [],
          }),
          TalentNode.create({
            gameKey: 'k_stat',
            name: 'A stat node',
            kind: TalentNodeKind.SMALL,
            cost: 1,
            maxRank: 10,
            requires: [],
          }),
        ],
      });

      return TreeScore.forAllocation({
        tree,
        allocation: TalentAllocation.create({}),
        effects: [
          { nodeGameKey: 'k_special', effectKey, value, isPerRank: false },
          { nodeGameKey: 'k_stat', effectKey: 'dmg_physical', value: 5, isPerRank: true },
        ],
        preset: FilterPreset.create({
          key: 'knight_physical',
          vocation: Vocation.KNIGHT,
          name: 'Physical',
          description: 'Physical output',
          objective: options.objective ?? PlannerObjective.DPS,
          emphasis: options.emphasis ?? { [effectKey]: 1, dmg_physical: 1 },
        }),
        context: TargetContext.create(
          mockTargetContextProps({ monsterCount: options.monsterCount ?? 3 }),
        ),
        budgetRemaining: 1000,
      });
    }

    it('should keep the two scales in separate fields and never sum them', () => {
      const sut = makeSpecialSut('special_slash', 40);
      const special = sut.findNode('k_special');
      const stat = sut.findNode('k_stat');

      // The special node scores blue and nothing green; the stat node the other way round. There is
      // no field anywhere carrying the two added together.
      expect(special?.specialScore).toBeGreaterThan(0);
      expect(special?.statScore).toBeUndefined();
      expect(stat?.statScore).toBeGreaterThan(0);
      expect(stat?.specialScore).toBeUndefined();
    });

    it('should divide a special value by the same path cost the green scale uses', () => {
      const sut = makeSpecialSut('special_precision', 6);
      const node = sut.findNode('k_special');

      // 6% output over a flat cost of 10.
      expect(node?.pathCost).toBe(10);
      expect(node?.specialScore).toBeCloseTo(0.6);
    });

    it('should band the blue scale against its own best, not against the green one', () => {
      const sut = makeSpecialSut('special_slash', 40);

      // The single blue node is the best blue node, whatever the green numbers look like.
      expect(sut.findNode('k_special')?.specialTier).toBe(ScoreTier.EXCELLENT);
    });

    it('should score a cleave at nothing against a single target', () => {
      const sut = makeSpecialSut('special_slash', 40, { monsterCount: 1 });

      expect(sut.findNode('k_special')?.specialScore).toBeUndefined();
    });

    it('should name the execute assumption on the whole result when a node leans on it', () => {
      const sut = makeSpecialSut('special_execute', 40);

      expect(sut.findNode('k_special')?.specialScore).toBeGreaterThan(0);
      expect(sut.unverifiedFields).toContain(EXECUTE_WINDOW);
    });

    it.each([
      ['special_tactics', SpecialUnratedReason.UNDOCUMENTED],
      ['special_momentum', SpecialUnratedReason.NOT_MODELLED],
      ['special_gift_of_life', SpecialUnratedReason.NOT_COLLECTED],
    ])('should report %s as unrated with its reason', (effectKey, reason) => {
      const sut = makeSpecialSut(effectKey, 10);
      const node = sut.findNode('k_special');

      expect(node?.specialScore).toBeUndefined();
      expect(node?.specialTier).toBeUndefined();
      expect(node?.specialUnratedReason).toBe(reason);
    });

    it('should leave a node with no special effect at all without an unrated reason', () => {
      const sut = makeSpecialSut('special_precision', 6);

      // Nothing to rate is not the same as refusing to rate something.
      expect(sut.findNode('k_stat')?.specialUnratedReason).toBeUndefined();
    });

    it('should price a blue node through the prerequisite chain like any other', () => {
      const tree = TalentTree.create({
        vocation: Vocation.KNIGHT,
        nodes: [
          TalentNode.create({
            gameKey: 'k_root',
            name: 'Root',
            kind: TalentNodeKind.SMALL,
            cost: 2,
            maxRank: 5,
            requires: [],
          }),
          TalentNode.create({
            gameKey: 'k_cleave',
            name: 'Cleaving Strikes',
            kind: TalentNodeKind.NOTABLE,
            cost: 20,
            maxRank: 1,
            requires: ['k_root'],
          }),
        ],
      });

      const sut = TreeScore.forAllocation({
        tree,
        allocation: TalentAllocation.create({}),
        effects: [
          { nodeGameKey: 'k_root', effectKey: 'lifeLeech', value: 1, isPerRank: true },
          { nodeGameKey: 'k_cleave', effectKey: 'special_slash', value: 40, isPerRank: false },
        ],
        preset: FilterPreset.create({
          key: 'knight_physical',
          vocation: Vocation.KNIGHT,
          name: 'Physical',
          description: 'Physical output',
          objective: PlannerObjective.DPS,
          emphasis: { special_slash: 1, dmg_physical: 1 },
        }),
        context: TargetContext.create(mockTargetContextProps({ monsterCount: 3 })),
        budgetRemaining: 1000,
      });

      // Locked behind a node the filter values at nothing — priced through it, not dropped.
      expect(sut.findNode('k_cleave')?.unlockCost).toBe(2);
      expect(sut.findNode('k_cleave')?.pathCost).toBe(22);
      expect(sut.findNode('k_cleave')?.specialScore).toBeGreaterThan(0);
    });
  });
});
