import { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import { MissileConfidence } from '../../domain/value-object/missile-confidence.enum';
import type { MissileAbilityDao, MissileAbilityReadModel } from './missile-ability.dao';

/**
 * The five measured pairings, as `missile-ability.seeder.ts` writes them — the paladin's basic
 * attack and the four spells the `Prison` capture paired bijectively (explorations/08).
 */
export const mockMissileAbilities: MissileAbilityReadModel[] = [
  {
    id: 1,
    missileId: 28,
    sourceKind: CombatSourceKind.SPELL,
    ability: 'exori dir moe',
    confidence: MissileConfidence.MEASURED,
  },
  {
    id: 2,
    missileId: 29,
    sourceKind: CombatSourceKind.SPELL,
    ability: 'adori mas frigo',
    confidence: MissileConfidence.MEASURED,
  },
  {
    id: 3,
    missileId: 35,
    sourceKind: CombatSourceKind.SPELL,
    ability: 'exevo tempo mas san',
    confidence: MissileConfidence.MEASURED,
  },
  {
    id: 4,
    missileId: 37,
    sourceKind: CombatSourceKind.BASIC,
    ability: null,
    confidence: MissileConfidence.MEASURED,
  },
  {
    id: 5,
    missileId: 38,
    sourceKind: CombatSourceKind.SPELL,
    ability: 'exori dir san',
    confidence: MissileConfidence.MEASURED,
  },
];

export function mockMissileAbilityDaoFactory(rows?: MissileAbilityReadModel[]): {
  mockMissileAbilityDao: jest.Mocked<MissileAbilityDao>;
} {
  return {
    mockMissileAbilityDao: {
      listAll: jest.fn().mockResolvedValue(rows ?? mockMissileAbilities),
    },
  };
}
