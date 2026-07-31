import { DAMAGE_MODEL } from './objective-weighting.vo';
import { RespecProjection } from './respec-projection.vo';
import { StatSource } from './stat-source.enum';
import type { TalentEffectType } from './stat-vector.vo';
import { TalentAllocation, type TalentRanksType } from './talent-allocation.vo';
import { mockTalentTreeVoFactory } from './talent-tree.vo.mock';

const EFFECTS: TalentEffectType[] = [
  { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 2, isPerRank: true },
  { nodeGameKey: 'p_crusader', effectKey: 'dmg_ice', value: 4, isPerRank: true },
  { nodeGameKey: 'p_divine_grace', effectKey: 'hpPct', value: 5, isPerRank: true },
  { nodeGameKey: 'p_zealot', effectKey: 'critChance', value: 8, isPerRank: false },
];

function makeSut(props?: {
  currentRanks?: TalentRanksType;
  proposedRanks?: TalentRanksType;
  budget?: number;
}) {
  const { mockTalentTree } = mockTalentTreeVoFactory();

  const sut = RespecProjection.between({
    tree: mockTalentTree,
    current: TalentAllocation.create(props?.currentRanks ?? { p_might: 3 }),
    proposed: TalentAllocation.create(props?.proposedRanks ?? { p_might: 1, p_crusader: 2 }),
    effects: EFFECTS,
    budget: props?.budget ?? 100,
  });

  return { sut, mockTalentTree };
}

const deltaFor = (sut: RespecProjection, statKey: string) =>
  sut.statDelta.find((entry) => entry.statKey === statKey);

describe('RespecProjection', () => {
  describe('between', () => {
    it('should report the per-stat delta between the current and proposed builds', () => {
      const { sut } = makeSut();

      // atkPct: 3 ranks × 2 = 6 now, 1 rank × 2 = 2 proposed → −4.
      expect(deltaFor(sut, 'atkPct')).toEqual({
        statKey: 'atkPct',
        source: StatSource.TALENT,
        value: -4,
      });
    });

    it('should report the points the current build frees and what the proposal costs', () => {
      const { sut } = makeSut();

      // p_might rank 3 costs 6; proposed is p_might rank 1 (1) + p_crusader rank 2 (9) = 10.
      expect(sut.pointsFreed).toBe(6);
      expect(sut.proposedCost).toBe(10);
      expect(sut.budget).toBe(100);
      expect(sut.unspentAfter).toBe(90);
    });

    it('should report a stat the proposal gains that the current build has none of', () => {
      const { sut } = makeSut();

      // p_crusader is only in the proposal: 2 ranks × 4 = +8 ice.
      expect(deltaFor(sut, 'dmg_ice')).toMatchObject({ value: 8 });
    });

    it('should report a stat being lost rather than dropping it from the delta', () => {
      const { sut } = makeSut({
        currentRanks: { p_might: 1, p_crusader: 3 },
        proposedRanks: { p_might: 1 },
      });

      // Losing all three ranks of ice is the single most important thing to surface.
      expect(deltaFor(sut, 'dmg_ice')).toMatchObject({ value: -12 });
    });

    it('should report an unchanged stat as a zero delta rather than omitting it', () => {
      const { sut } = makeSut({
        currentRanks: { p_might: 2 },
        proposedRanks: { p_might: 2, p_crusader: 1 },
      });

      expect(deltaFor(sut, 'atkPct')).toMatchObject({ value: 0 });
    });

    it('should count a notable once when it is gained', () => {
      const { sut } = makeSut({
        currentRanks: { p_might: 1, p_crusader: 1 },
        proposedRanks: { p_might: 1, p_crusader: 1, p_zealot: 1 },
      });

      expect(deltaFor(sut, 'critChance')).toMatchObject({ value: 8 });
    });

    it('should report nothing unspent when the proposal costs more than the budget allows', () => {
      const { sut } = makeSut({ budget: 5 });

      expect(sut.unspentAfter).toBe(0);
    });
  });

  describe('its uncertainty', () => {
    it('should name the damage model and the term whenever a damage stat moves', () => {
      const { sut } = makeSut();

      expect(sut.isUncertain).toBe(true);
      expect(sut.unverifiedFields).toEqual(expect.arrayContaining([DAMAGE_MODEL, 'atkPct']));
    });

    it('should name an element damage term that moved', () => {
      const { sut } = makeSut();

      expect(sut.unverifiedFields).toContain('dmg_ice');
    });

    it('should stay certain when only stats outside the damage model move', () => {
      const { sut } = makeSut({
        currentRanks: { p_might: 1 },
        proposedRanks: { p_might: 1, p_divine_grace: 2 },
      });

      // hpPct is exact arithmetic and nothing about it depends on the unmodelled damage roll.
      expect(deltaFor(sut, 'hpPct')).toMatchObject({ value: 10 });
      expect(sut.unverifiedFields).toEqual([]);
      expect(sut.isUncertain).toBe(false);
    });
  });
});
