import { BadRequestException } from '@nestjs/common';

import { Element } from './element.enum';
import { PlannerObjective } from './planner-objective.enum';
import { TargetContextKind } from './target-context-kind.enum';
import { mockTargetContextProps, mockTrollResistances } from './target-context.mock';
import { TargetContext, type TargetContextPropsType } from './target-context.vo';

type MakeSutPropsType = {
  overrides?: Partial<TargetContextPropsType>;
};

function makeSut(props?: MakeSutPropsType) {
  const mockProps = mockTargetContextProps(props?.overrides);

  return { sut: TargetContext.create(mockProps), mockProps };
}

/** Every element but the one named, so the profile is one key short of the closed set. */
function profileMissing(element: Element): Record<Element, number> {
  const { [element]: _dropped, ...rest } = mockTrollResistances;

  return rest as Record<Element, number>;
}

describe('TargetContext', () => {
  describe('create', () => {
    it('should expose every field it was built from', () => {
      const { sut, mockProps } = makeSut();

      expect(sut.kind).toBe(mockProps.kind);
      expect(sut.targetKey).toBe(mockProps.targetKey);
      expect(sut.targetName).toBe(mockProps.targetName);
      expect(sut.resistances).toEqual(mockProps.resistances);
      expect(sut.effectiveHp).toBe(mockProps.effectiveHp);
      expect(sut.incomingDamageMix).toEqual(mockProps.incomingDamageMix);
      expect(sut.expectedFightDurationMs).toBe(mockProps.expectedFightDurationMs);
      expect(sut.monsterCount).toBe(mockProps.monsterCount);
      expect(sut.spawnCadenceMs).toBe(mockProps.spawnCadenceMs);
      expect(sut.constraints).toEqual(mockProps.constraints);
      expect(sut.snapshotId).toBe(mockProps.snapshotId);
    });

    it.each([
      ['the resistance profile', 'resistances' as const],
      ['the incoming damage mix', 'incomingDamageMix' as const],
    ])('should reject %s missing an element rather than defaulting it', (_label, field) => {
      expect(() => makeSut({ overrides: { [field]: profileMissing(Element.ICE) } })).toThrow(
        BadRequestException,
      );
    });

    it('should name the missing element so the caller knows which data source is short', () => {
      expect(() => makeSut({ overrides: { resistances: profileMissing(Element.DEATH) } })).toThrow(
        /death/,
      );
    });

    it.each([
      ['a non-positive effective HP', { effectiveHp: 0 }],
      ['a monster count below 1', { monsterCount: 0 }],
      ['a non-positive fight duration', { expectedFightDurationMs: 0 }],
    ])('should reject %s', (_label, overrides) => {
      expect(() => makeSut({ overrides })).toThrow(BadRequestException);
    });

    it('should reject a character level below 1', () => {
      const { mockProps } = makeSut();

      expect(() =>
        TargetContext.create({ ...mockProps, constraints: { ...mockProps.constraints, level: 0 } }),
      ).toThrow(BadRequestException);
    });
  });

  describe('immutability', () => {
    it('should not let its resistance profile be written through', () => {
      const { sut } = makeSut();

      expect(() => {
        (sut.resistances as Record<Element, number>)[Element.FIRE] = 99;
      }).toThrow(TypeError);
    });

    it('should not let its owned items be appended to', () => {
      const { sut } = makeSut();

      expect(() => (sut.constraints.ownedItemKeys as string[]).push('demon armor')).toThrow(
        TypeError,
      );
    });

    it('should not change when the props object it was built from is mutated afterwards', () => {
      const { sut, mockProps } = makeSut();

      mockProps.effectiveHp = 999_999;

      expect(sut.effectiveHp).toBe(100);
    });
  });

  describe('resistances', () => {
    it('should read a positive value as resistant and a negative one as vulnerable', () => {
      const { sut } = makeSut();

      expect(sut.isResistantTo(Element.ENERGY)).toBe(true);
      expect(sut.isVulnerableTo(Element.EARTH)).toBe(true);
    });

    it('should keep a negative value negative rather than clamping it to zero', () => {
      const { sut } = makeSut();

      expect(sut.resistances[Element.EARTH]).toBe(-10);
    });

    it('should treat a neutral element as neither resistant nor vulnerable', () => {
      const { sut } = makeSut();

      expect(sut.isResistantTo(Element.PHYSICAL)).toBe(false);
      expect(sut.isVulnerableTo(Element.PHYSICAL)).toBe(false);
    });
  });

  describe('hash', () => {
    it('should be equal for two contexts with the same values built in a different key order', () => {
      const { sut, mockProps } = makeSut();
      const reordered = TargetContext.create({
        snapshotId: mockProps.snapshotId,
        unverifiedFields: mockProps.unverifiedFields,
        constraints: mockProps.constraints,
        stageBossKey: mockProps.stageBossKey,
        spawnCadenceMs: mockProps.spawnCadenceMs,
        monsterCount: mockProps.monsterCount,
        expectedFightDurationMs: mockProps.expectedFightDurationMs,
        incomingDamageMix: mockProps.incomingDamageMix,
        effectiveHp: mockProps.effectiveHp,
        resistances: {
          [Element.DEATH]: -10,
          [Element.HOLY]: 10,
          [Element.ICE]: 0,
          [Element.FIRE]: 0,
          [Element.EARTH]: -10,
          [Element.ENERGY]: 20,
          [Element.PHYSICAL]: 0,
        },
        targetName: mockProps.targetName,
        targetKey: mockProps.targetKey,
        kind: mockProps.kind,
      });

      expect(reordered.hash).toBe(sut.hash);
    });

    it.each<[string, Partial<TargetContextPropsType>]>([
      ['kind', { kind: TargetContextKind.BOSS_RUN }],
      ['targetKey', { targetKey: 'elf-lair' }],
      ['effectiveHp', { effectiveHp: 101 }],
      ['expectedFightDurationMs', { expectedFightDurationMs: 4001 }],
      ['monsterCount', { monsterCount: 5 }],
      ['spawnCadenceMs', { spawnCadenceMs: 2201 }],
      ['snapshotId', { snapshotId: 2 }],
      ['unverifiedFields', { unverifiedFields: ['effectiveHp'] }],
    ])('should change when %s changes', (_label, overrides) => {
      const { sut } = makeSut();

      expect(makeSut({ overrides }).sut.hash).not.toBe(sut.hash);
    });

    it('should change when a single resistance changes', () => {
      const { sut } = makeSut();
      const nudged = makeSut({
        overrides: { resistances: { ...mockTrollResistances, [Element.ICE]: 1 } },
      });

      expect(nudged.sut.hash).not.toBe(sut.hash);
    });
  });

  describe('uncertainty', () => {
    it('should report no unverified fields when every number is derivable', () => {
      const { sut } = makeSut();

      expect(sut.isUncertain).toBe(false);
      expect(sut.unverifiedFields).toEqual([]);
    });

    it('should name the fields it could not verify', () => {
      const { sut } = makeSut({
        overrides: {
          kind: TargetContextKind.STAGE_BOSS,
          unverifiedFields: ['effectiveHp', 'incomingDamageMix'],
        },
      });

      expect(sut.isUncertain).toBe(true);
      expect(sut.unverifiedFields).toEqual(['effectiveHp', 'incomingDamageMix']);
    });
  });

  describe('serialization', () => {
    it('should round-trip through JSON unchanged', () => {
      const { sut } = makeSut();

      const revived = TargetContext.create(
        JSON.parse(JSON.stringify(sut)) as TargetContextPropsType,
      );

      expect(revived.hash).toBe(sut.hash);
      expect(revived.toJSON()).toEqual(sut.toJSON());
    });
  });
});

describe('the exposed enums', () => {
  it('should carry the kinds every planner discriminates on', () => {
    expect(Object.values(TargetContextKind)).toEqual([
      'none',
      'hunt',
      'stage_boss',
      'boss_run',
      'pvp',
    ]);
  });

  it('should carry the objectives shared by every planner', () => {
    expect(Object.values(PlannerObjective)).toEqual([
      'dps',
      'sustain',
      'ehp',
      'xp_per_hour',
      'gold_per_hour',
    ]);
  });
});
