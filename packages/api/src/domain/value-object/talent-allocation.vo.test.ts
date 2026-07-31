import { BadRequestException } from '@nestjs/common';

import {
  mockCharacterSnapshotAggregateFactory,
  mockStatReferenceValues,
} from '../aggregate/character-snapshot.aggregate.mock';
import { Element } from './element.enum';
import { StatSource } from './stat-source.enum';
import type { TalentEffectType } from './stat-vector.vo';
import { TalentAllocation, type TalentRanksType } from './talent-allocation.vo';
import { mockTalentTreeVoFactory } from './talent-tree.vo.mock';
import { TalentViolationRule } from './talent-violation-rule.enum';

/** Might 3 → 6, Divine Grace 2 → 9, Zealot → 40. */
const LEGAL_RANKS: TalentRanksType = { p_might: 3, p_divine_grace: 2, p_zealot: 1 };
const LEGAL_COST = 55;

function makeSut(props?: { overrides?: TalentRanksType }) {
  const { mockTalentTree } = mockTalentTreeVoFactory();

  const mockRanks: TalentRanksType = props?.overrides ?? LEGAL_RANKS;

  const sut = TalentAllocation.create(mockRanks);

  return { sut, mockRanks, mockTalentTree };
}

describe('TalentAllocation', () => {
  describe('create', () => {
    it('should hold only the nodes actually ranked', () => {
      const { sut } = makeSut({ overrides: { p_might: 3, p_marksman: 0 } });

      expect(sut.ranks).toEqual({ p_might: 3 });
      expect(sut.rankOf('p_might')).toBe(3);
      expect(sut.rankOf('p_marksman')).toBe(0);
    });

    it.each([-1, 1.5])('should throw for the malformed rank %s', (rank) => {
      expect(() => makeSut({ overrides: { p_might: rank } })).toThrow(BadRequestException);
    });
  });

  describe('empty', () => {
    it('should hold nothing and cost nothing', () => {
      const { mockTalentTree } = makeSut();

      const sut = TalentAllocation.empty();

      expect(sut.ranks).toEqual({});
      expect(sut.costIn(mockTalentTree)).toBe(0);
    });
  });

  describe('costIn', () => {
    it('should sum smalls cumulatively and notables flat', () => {
      const { sut, mockTalentTree } = makeSut();

      expect(sut.costIn(mockTalentTree)).toBe(LEGAL_COST);
    });

    it('should charge nothing for an unknown node or a rank above the max', () => {
      const { sut, mockTalentTree } = makeSut({
        overrides: { k_fury: 4, p_marksman: 99 },
      });

      expect(sut.costIn(mockTalentTree)).toBe(0);
    });
  });

  describe('toStatVector', () => {
    const effects: TalentEffectType[] = [
      { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
      { nodeGameKey: 'p_crusader', effectKey: 'atkPct', value: 2, isPerRank: true },
      { nodeGameKey: 'p_zealot', effectKey: 'critChance', value: 5, isPerRank: false },
    ];

    it('should multiply a small’s effect by its rank', () => {
      const { sut } = makeSut({ overrides: { p_might: 4 } });

      expect(sut.toStatVector([effects[0]!])).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 6 },
      ]);
    });

    it('should apply a notable’s effect once regardless of rank', () => {
      const { sut } = makeSut({ overrides: { p_zealot: 1 } });

      expect(sut.toStatVector([effects[2]!])).toEqual([
        { statKey: 'critChance', source: StatSource.TALENT, value: 5 },
      ]);
    });

    it('should sum two nodes contributing the same stat into one entry', () => {
      const { sut } = makeSut({ overrides: { p_might: 2, p_crusader: 3 } });

      expect(sut.toStatVector(effects)).toEqual(
        expect.arrayContaining([{ statKey: 'atkPct', source: StatSource.TALENT, value: 9 }]),
      );
    });

    it.each([
      ['absorb_all', 'absorb'],
      ['dmg_all', 'dmg'],
    ])('should expand %s across all seven elements at the same value', (effectKey, prefix) => {
      const { sut } = makeSut({ overrides: { p_might: 2 } });

      const vector = sut.toStatVector([
        { nodeGameKey: 'p_might', effectKey, value: 1, isPerRank: true },
      ]);

      expect(vector).toHaveLength(7);
      expect(vector.map((entry) => entry.statKey).sort()).toEqual(
        Object.values(Element)
          .map((element) => `${prefix}_${element}`)
          .sort(),
      );
      expect(vector.every((entry) => entry.value === 2)).toBe(true);
    });

    it('should emit a zero-valued vector for an empty allocation rather than nothing at all', () => {
      const vector = TalentAllocation.empty().toStatVector(effects);

      expect(vector).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 0 },
        { statKey: 'critChance', source: StatSource.TALENT, value: 0 },
      ]);
    });

    it('should emit the same entries a character snapshot flattens the same talents to', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      mockCharacterSnapshot.flatten(mockStatReferenceValues);

      // The snapshot fixture holds p_might at rank 10; the same ranks through the planner must
      // land on the identical entry, or a planned build cannot be compared with a measured one.
      const sut = TalentAllocation.create({ p_might: 10 });

      expect(sut.toStatVector(mockStatReferenceValues.talentEffects)).toEqual(
        mockCharacterSnapshot.stats.filter((entry) => entry.source === StatSource.TALENT),
      );
    });

    it('should keep a key the allocation earns nothing of on the vector at zero', () => {
      const { sut } = makeSut({ overrides: { p_might: 1 } });

      expect(sut.toStatVector(effects)).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 1.5 },
        { statKey: 'critChance', source: StatSource.TALENT, value: 0 },
      ]);
    });
  });

  describe('validateAgainst', () => {
    it('should accept an allocation on budget and report nothing unspent', () => {
      const { sut, mockTalentTree } = makeSut();

      const result = sut.validateAgainst(mockTalentTree, LEGAL_COST);

      expect(result.isLegal).toBe(true);
      expect(result.violations).toEqual([]);
      expect(result.spent).toBe(LEGAL_COST);
      expect(result.unspent).toBe(0);
    });

    it('should accept an allocation under budget and report the unspent points', () => {
      const { sut, mockTalentTree } = makeSut();

      const result = sut.validateAgainst(mockTalentTree, LEGAL_COST + 12);

      expect(result.isLegal).toBe(true);
      expect(result.budget).toBe(LEGAL_COST + 12);
      expect(result.unspent).toBe(12);
    });

    it('should reject an allocation over budget reporting what was spent and what was available', () => {
      const { sut, mockTalentTree } = makeSut();

      const result = sut.validateAgainst(mockTalentTree, LEGAL_COST - 1);

      expect(result.isLegal).toBe(false);
      expect(result.violations).toEqual([
        expect.objectContaining({
          rule: TalentViolationRule.OVER_BUDGET,
          nodeGameKey: undefined,
          message: `Over budget: ${LEGAL_COST} points spent, ${LEGAL_COST - 1} available`,
        }),
      ]);
      expect(result.unspent).toBe(0);
    });

    it('should accept a node whose ANY-of prerequisite holds at least one rank', () => {
      const { sut, mockTalentTree } = makeSut({
        overrides: { p_might: 1, p_crusader: 1, p_zealot: 1 },
      });

      expect(sut.validateAgainst(mockTalentTree, 100).violations).toEqual([]);
    });

    it('should reject a node with no ranked prerequisite, naming it and every acceptable one', () => {
      const { sut, mockTalentTree } = makeSut({ overrides: { p_might: 1, p_zealot: 1 } });

      const [violation, ...rest] = sut.validateAgainst(mockTalentTree, 100).violations;

      expect(rest).toEqual([]);
      expect(violation).toMatchObject({
        rule: TalentViolationRule.MISSING_PREREQUISITE,
        nodeGameKey: 'p_zealot',
        prerequisiteOptions: ['p_divine_grace', 'p_crusader'],
      });
      expect(violation?.message).toBe(
        'Zealot (p_zealot) requires at least 1 rank in Divine Grace (p_divine_grace) or Crusader (p_crusader)',
      );
    });

    it('should reject an unknown node by its game key rather than ignoring it', () => {
      const { sut, mockTalentTree } = makeSut({ overrides: { k_fury: 4 } });

      expect(sut.validateAgainst(mockTalentTree, 100).violations).toEqual([
        expect.objectContaining({
          rule: TalentViolationRule.UNKNOWN_NODE,
          nodeGameKey: 'k_fury',
          message: '"k_fury" is not a node of the paladin talent tree',
        }),
      ]);
    });

    it('should reject a rank above the node’s max, naming the node', () => {
      const { sut, mockTalentTree } = makeSut({ overrides: { p_might: 11 } });

      expect(sut.validateAgainst(mockTalentTree, 100).violations).toEqual([
        expect.objectContaining({
          rule: TalentViolationRule.RANK_EXCEEDS_MAX,
          nodeGameKey: 'p_might',
          message: 'Might (p_might): rank 11 exceeds its max of 10',
        }),
      ]);
    });

    it('should report every violation rather than stopping at the first', () => {
      const { sut, mockTalentTree } = makeSut({
        overrides: { k_fury: 1, p_marksman: 6, p_zealot: 1 },
      });

      const result = sut.validateAgainst(mockTalentTree, 0);

      expect(result.violations.map((violation) => violation.rule)).toEqual([
        TalentViolationRule.UNKNOWN_NODE,
        TalentViolationRule.RANK_EXCEEDS_MAX,
        TalentViolationRule.MISSING_PREREQUISITE,
        TalentViolationRule.MISSING_PREREQUISITE,
        TalentViolationRule.OVER_BUDGET,
      ]);
    });
  });
});
