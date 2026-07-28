import { Element } from '../../domain/value-object/element.enum';
import type {
  HuntReadModel,
  MonsterReadModel,
  SnapshotMultipliersReadModel,
  TargetListItemReadModel,
  TargetReferenceDao,
} from './target-reference.dao';

/** Troll's real resist row, the worked example the roadmap states. */
export const mockTrollResists = [
  { element: Element.PHYSICAL, value: 0 },
  { element: Element.ENERGY, value: 20 },
  { element: Element.EARTH, value: -10 },
  { element: Element.FIRE, value: 0 },
  { element: Element.ICE, value: 0 },
  { element: Element.HOLY, value: 10 },
  { element: Element.DEATH, value: -10 },
];

export function mockMonsterReadModel(overrides?: Partial<MonsterReadModel>): MonsterReadModel {
  return {
    monsterId: 1,
    gameKey: 'troll',
    name: 'Troll',
    hp: 50,
    exp: 20,
    dmgMin: 0,
    dmgMax: 15,
    abilities: [],
    resists: mockTrollResists,
    ...overrides,
  };
}

export function mockHuntReadModel(overrides?: Partial<HuntReadModel>): HuntReadModel {
  return {
    huntId: 1,
    gameKey: 'troll-cave',
    name: 'Troll Cave',
    minLevel: 1,
    maxAlive: 4,
    spawnMs: 2200,
    bossMonsterId: null,
    bossGameKey: null,
    bossName: null,
    monsters: [
      { position: 0, weight: null, monster: mockMonsterReadModel() },
      {
        position: 1,
        weight: null,
        monster: mockMonsterReadModel({
          monsterId: 2,
          gameKey: 'swamp_troll',
          name: 'Swamp Troll',
          hp: 150,
          exp: 40,
        }),
      },
    ],
    ...overrides,
  };
}

/** `adminConfig.monsterMult` as `data/server-config.json` states it, verbatim. */
export function mockSnapshotMultipliers(
  overrides?: Partial<SnapshotMultipliersReadModel>,
): SnapshotMultipliersReadModel {
  return {
    snapshotId: 1,
    monsterMult: {
      config: {
        boss: { hp: 150, atk: 200, def: 300, exp: 100 },
        monster: { hp: 200, atk: 200, def: 150, exp: 100 },
        stageBoss: { hp: 300, atk: 200, def: 300, exp: 200 },
      },
      defaults: {
        monster: { hp: 100, atk: 100, def: 100, exp: 100 },
        boss: { hp: 100, atk: 100, def: 100, exp: 100 },
        stageBoss: { hp: 100, atk: 100, def: 100, exp: 100 },
      },
    },
    ...overrides,
  };
}

export function mockTargetListItem(
  overrides?: Partial<TargetListItemReadModel>,
): TargetListItemReadModel {
  return {
    huntId: 1,
    huntKey: 'troll-cave',
    huntName: 'Troll Cave',
    minLevel: 1,
    stageBossMonsterId: null,
    stageBossName: null,
    ...overrides,
  };
}

export function mockTargetReferenceDaoFactory() {
  const mockMonster = mockMonsterReadModel();
  const mockHunt = mockHuntReadModel();
  const mockMultipliers = mockSnapshotMultipliers();

  const mockTargetReferenceDao: jest.Mocked<TargetReferenceDao> = {
    findMonster: jest.fn().mockResolvedValue(mockMonster),
    findHunt: jest.fn().mockResolvedValue(mockHunt),
    findLatestMultipliers: jest.fn().mockResolvedValue(mockMultipliers),
    listTargets: jest.fn().mockResolvedValue([mockTargetListItem()]),
  };

  return { mockTargetReferenceDao, mockMonster, mockHunt, mockMultipliers };
}
