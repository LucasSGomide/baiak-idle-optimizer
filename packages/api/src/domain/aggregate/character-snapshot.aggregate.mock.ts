import { EquipSlot } from '../value-object/equip-slot.enum';
import { ImbuementTier } from '../value-object/imbuement-tier.enum';
import { Tier } from '../value-object/tier.enum';
import { Vocation } from '../value-object/vocation.enum';
import type {
  CharacterSnapshotPropsType,
  StatReferenceValuesType,
} from './character-snapshot.aggregate';
import { CharacterSnapshot } from './character-snapshot.aggregate';

const defaultProps: CharacterSnapshotPropsType = {
  gameId: 'any-game-id',
  name: 'any-name',
  vocation: Vocation.PALADIN,
  level: 120,
  capturedAt: new Date('2026-01-01T00:00:00.000Z'),
  skills: { magic: 22, distance: 95 },
  volatile: { exp: 1_234_567, gold: 89_000, stamina: 2_520 },
  talents: [
    { nodeGameKey: 'p_might', rank: 10 },
    { nodeGameKey: 'p_aim', rank: 5 },
  ],
  equipment: [
    {
      slot: EquipSlot.WEAPON,
      itemGameKey: 'falcon bow',
      tier: Tier.EPIC,
      attributes: [
        { attributeGameId: 5, level: 3 },
        { attributeGameId: 18, level: 2 },
      ],
      imbuements: [
        { imbuementGameId: 'strike', tier: ImbuementTier.POWERFUL, msRemaining: 7_200_000 },
        { imbuementGameId: 'vampirism', tier: ImbuementTier.INTRICATE, msRemaining: 3_600_000 },
      ],
    },
    {
      slot: EquipSlot.HELMET,
      itemGameKey: 'golden helmet',
      tier: Tier.COMMON,
      attributes: [],
      imbuements: [],
    },
  ],
};

/**
 * Reference values that flatten the default build into exactly two entries — one per source, which
 * is what a test asserting on the stat vector's shape needs. `p_might` at rank 10 × 1.5 gives
 * `atkPct` 15; rarity attribute 5 at level 3 × 0.35 gives `critChance` 1.05.
 */
export const mockStatReferenceValues: StatReferenceValuesType = {
  talentEffects: [{ nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true }],
  rarityAttributes: [{ gameId: 5, name: 'Crit Chance', perLevel: 0.35 }],
  imbuementEffects: [],
  itemBaseStats: [],
};

export function mockCharacterSnapshotAggregateFactory(
  overrides?: Partial<CharacterSnapshotPropsType>,
): { mockCharacterSnapshot: CharacterSnapshot } {
  return {
    mockCharacterSnapshot: CharacterSnapshot.create({ ...defaultProps, ...overrides }),
  };
}

/** The same aggregate with its stat vector already derived, for tests about persistence. */
export function mockFlattenedCharacterSnapshotFactory(
  overrides?: Partial<CharacterSnapshotPropsType>,
  reference: StatReferenceValuesType = mockStatReferenceValues,
): { mockCharacterSnapshot: CharacterSnapshot } {
  const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory(overrides);

  mockCharacterSnapshot.flatten(reference);

  return { mockCharacterSnapshot };
}
