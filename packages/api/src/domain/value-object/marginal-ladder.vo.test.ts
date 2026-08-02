import { BadRequestException } from '@nestjs/common';

import { MarginalLadder } from './marginal-ladder.vo';
import { DAMAGE_MODEL } from './objective-weighting.vo';
import { PlannerObjective } from './planner-objective.enum';
import { StatSource } from './stat-source.enum';
import type { TalentEffectType } from './stat-vector.vo';
import { TalentAllocation, type TalentRanksType } from './talent-allocation.vo';
import { mockTalentTreeVoFactory } from './talent-tree.vo.mock';
import { mockTargetContextProps, mockTrollResistances } from './target-context.mock';
import { TargetContext, type ElementProfileType } from './target-context.vo';

const EFFECTS: TalentEffectType[] = [
  { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 2, isPerRank: true },
  { nodeGameKey: 'p_marksman', effectKey: 'dmg_holy', value: 10, isPerRank: true },
  { nodeGameKey: 'p_crusader', effectKey: 'dmg_ice', value: 10, isPerRank: true },
  { nodeGameKey: 'p_divine_grace', effectKey: 'hpPct', value: 5, isPerRank: true },
  { nodeGameKey: 'p_zealot', effectKey: 'critChance', value: 8, isPerRank: false },
];

function makeSut(props?: {
  ranks?: TalentRanksType;
  objective?: PlannerObjective;
  budgetRemaining?: number;
  resistances?: Partial<ElementProfileType>;
}) {
  const { mockTalentTree } = mockTalentTreeVoFactory();
  const mockTargetContext = TargetContext.create(
    mockTargetContextProps({
      resistances: { ...mockTrollResistances, ...props?.resistances },
    }),
  );

  const sut = MarginalLadder.forAllocation({
    tree: mockTalentTree,
    allocation: TalentAllocation.create(props?.ranks ?? { p_might: 1 }),
    effects: EFFECTS,
    objective: props?.objective ?? PlannerObjective.DPS,
    context: mockTargetContext,
    budgetRemaining: props?.budgetRemaining ?? 1000,
  });

  return { sut, mockTalentTree, mockTargetContext };
}

const keysOf = (ladder: MarginalLadder) => ladder.entries.map((entry) => entry.nodeGameKey);

describe('MarginalLadder', () => {
  describe('forAllocation', () => {
    it('should rank the legal next points best per point first', () => {
      const { sut } = makeSut();

      expect(sut.entries.length).toBeGreaterThan(1);
      const scores = sut.entries.map((entry) => entry.scorePerPoint ?? -Infinity);
      expect(scores).toEqual([...scores].sort((left, right) => right - left));
    });

    it('should leave out a node whose ANY-of prerequisite is unmet', () => {
      // Nothing is ranked, so only the free root p_might is reachable.
      const { sut } = makeSut({ ranks: {} });

      expect(keysOf(sut)).toEqual(['p_might']);
    });

    it('should include a node as soon as one of its ANY-of prerequisites holds a rank', () => {
      const { sut } = makeSut({ ranks: { p_might: 1, p_crusader: 1 } });

      expect(keysOf(sut)).toContain('p_zealot');
    });

    it('should leave out a node already at max rank', () => {
      const { sut } = makeSut({ ranks: { p_might: 10 } });

      expect(keysOf(sut)).not.toContain('p_might');
    });

    it('should leave out a next rank that costs more than the remaining budget', () => {
      // p_might rank 2 costs 2; p_marksman rank 1 costs 2; nothing else is under 3.
      const { sut } = makeSut({ ranks: { p_might: 1 }, budgetRemaining: 2 });

      expect(sut.entries.every((entry) => entry.pointCost <= 2)).toBe(true);
      expect(keysOf(sut)).not.toContain('p_divine_grace');
    });

    it('should price the next rank incrementally, not at the node’s flat cost', () => {
      const { sut } = makeSut({ ranks: { p_might: 5 } });

      // p_might costs 1/rank: rank 6 costs 6, not the flat cost of 1.
      expect(sut.entries.find((entry) => entry.nodeGameKey === 'p_might')).toMatchObject({
        nextRank: 6,
        pointCost: 6,
      });
    });

    it('should make a later rank of the same node worse per point than an earlier one', () => {
      const cheap = makeSut({ ranks: { p_might: 1 } }).sut.entries.find(
        (entry) => entry.nodeGameKey === 'p_might',
      );
      const dear = makeSut({ ranks: { p_might: 8 } }).sut.entries.find(
        (entry) => entry.nodeGameKey === 'p_might',
      );

      expect(cheap!.scorePerPoint!).toBeGreaterThan(dear!.scorePerPoint!);
    });

    it('should carry the stat delta one more rank buys', () => {
      const { sut } = makeSut({ ranks: { p_might: 2 } });

      expect(sut.entries.find((entry) => entry.nodeGameKey === 'p_might')?.statDelta).toEqual([
        { statKey: 'atkPct', value: 2, source: StatSource.TALENT },
      ]);
    });

    it('should give a notable its whole flat effect at rank 1', () => {
      const { sut } = makeSut({ ranks: { p_might: 1, p_crusader: 1 } });

      expect(sut.entries.find((entry) => entry.nodeGameKey === 'p_zealot')?.statDelta).toEqual([
        { statKey: 'critChance', value: 8, source: StatSource.TALENT },
      ]);
    });
  });

  describe('the proven resistance weighting', () => {
    it('should rank a damage node lower against a target that resists its element', () => {
      const resistant = makeSut({
        ranks: { p_might: 1 },
        resistances: { holy: 75 },
      }).sut.entries.find((entry) => entry.nodeGameKey === 'p_marksman');

      const vulnerable = makeSut({
        ranks: { p_might: 1 },
        resistances: { holy: -25 },
      }).sut.entries.find((entry) => entry.nodeGameKey === 'p_marksman');

      expect(vulnerable!.scorePerPoint!).toBeGreaterThan(resistant!.scorePerPoint!);
      // 0.25 vs 1.25 — the measured law, not a curve.
      expect(vulnerable!.scorePerPoint! / resistant!.scorePerPoint!).toBeCloseTo(5, 5);
    });

    it('should score a damage node at zero against a fully immune target', () => {
      const { sut } = makeSut({ ranks: { p_might: 1 }, resistances: { holy: 100 } });

      expect(
        sut.entries.find((entry) => entry.nodeGameKey === 'p_marksman')?.scorePerPoint,
      ).toBeUndefined();
    });
  });

  describe('its uncertainty', () => {
    it('should always name the damage model, because the base roll is not modelled', () => {
      const { sut } = makeSut();

      expect(sut.unverifiedFields).toContain(DAMAGE_MODEL);
      expect(sut.isUncertain).toBe(true);
    });

    it('should name every unverified term that actually contributed to a score', () => {
      const { sut } = makeSut({ ranks: { p_might: 1, p_crusader: 1 } });

      expect(sut.unverifiedFields).toEqual(expect.arrayContaining(['atkPct', 'critChance']));
    });

    it('should not name a term no scored entry leaned on', () => {
      // Under EHP nothing weights atkPct, so it never enters a score.
      const { sut } = makeSut({ objective: PlannerObjective.EHP });

      expect(sut.unverifiedFields).not.toContain('atkPct');
    });
  });

  describe('create', () => {
    it('should reject an unscored entry when nothing is named as unverified', () => {
      expect(() =>
        MarginalLadder.create({
          objective: PlannerObjective.DPS,
          budgetRemaining: 10,
          entries: [
            {
              nodeGameKey: 'p_might',
              nodeName: 'Might',
              nextRank: 1,
              pointCost: 1,
              statDelta: [],
              scorePerPoint: undefined,
            },
          ],
          unverifiedFields: [],
          calibratedFields: [],
        }),
      ).toThrow(BadRequestException);
    });

    it('should allow an unscored entry when the uncertainty is named', () => {
      const sut = MarginalLadder.create({
        objective: PlannerObjective.DPS,
        budgetRemaining: 10,
        entries: [
          {
            nodeGameKey: 'p_might',
            nodeName: 'Might',
            nextRank: 1,
            pointCost: 1,
            statDelta: [],
            scorePerPoint: undefined,
          },
        ],
        unverifiedFields: [DAMAGE_MODEL],
        calibratedFields: [],
      });

      expect(sut.entries).toHaveLength(1);
      expect(sut.isUncertain).toBe(true);
    });

    it('should sort an unscored but legal point last rather than dropping it', () => {
      const sut = MarginalLadder.create({
        objective: PlannerObjective.DPS,
        budgetRemaining: 10,
        entries: [
          {
            nodeGameKey: 'p_unscored',
            nodeName: 'Unscored',
            nextRank: 1,
            pointCost: 1,
            statDelta: [],
            scorePerPoint: undefined,
          },
          {
            nodeGameKey: 'p_scored',
            nodeName: 'Scored',
            nextRank: 1,
            pointCost: 1,
            statDelta: [],
            scorePerPoint: 0.5,
          },
        ],
        unverifiedFields: [DAMAGE_MODEL],
        calibratedFields: [],
      });

      expect(sut.entries.map((entry) => entry.nodeGameKey)).toEqual(['p_scored', 'p_unscored']);
    });
  });
});
