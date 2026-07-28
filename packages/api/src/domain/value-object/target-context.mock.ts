import { Element } from './element.enum';
import { TargetContextKind } from './target-context-kind.enum';
import { Vocation } from './vocation.enum';
import type { ElementProfileType, TargetContextPropsType } from './target-context.vo';

/** Troll's real profile — the worked example the roadmap states, so a test reads as a fact. */
export const mockTrollResistances: ElementProfileType = {
  [Element.PHYSICAL]: 0,
  [Element.ENERGY]: 20,
  [Element.EARTH]: -10,
  [Element.FIRE]: 0,
  [Element.ICE]: 0,
  [Element.HOLY]: 10,
  [Element.DEATH]: -10,
};

export const mockPhysicalDamageMix: ElementProfileType = {
  [Element.PHYSICAL]: 1,
  [Element.ENERGY]: 0,
  [Element.EARTH]: 0,
  [Element.FIRE]: 0,
  [Element.ICE]: 0,
  [Element.HOLY]: 0,
  [Element.DEATH]: 0,
};

export function mockTargetContextProps(
  overrides: Partial<TargetContextPropsType> = {},
): TargetContextPropsType {
  return {
    kind: TargetContextKind.HUNT,
    targetKey: 'troll-cave',
    targetName: 'Troll Cave',
    resistances: mockTrollResistances,
    effectiveHp: 100,
    incomingDamageMix: mockPhysicalDamageMix,
    expectedFightDurationMs: 4000,
    monsterCount: 4,
    spawnCadenceMs: 2200,
    stageBossKey: undefined,
    constraints: { vocation: Vocation.KNIGHT, level: 100, ownedItemKeys: ['hand axe'] },
    unverifiedFields: [],
    snapshotId: 1,
    ...overrides,
  };
}
