import { EquipSlot } from '../value-object/equip-slot.enum';
import { ImbuementTier } from '../value-object/imbuement-tier.enum';
import { Tier } from '../value-object/tier.enum';
import { Vocation } from '../value-object/vocation.enum';
import type { CharacterSnapshotPropsType } from './character-snapshot.aggregate';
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

export function mockCharacterSnapshotAggregateFactory(
  overrides?: Partial<CharacterSnapshotPropsType>,
): { mockCharacterSnapshot: CharacterSnapshot } {
  return {
    mockCharacterSnapshot: CharacterSnapshot.create({ ...defaultProps, ...overrides }),
  };
}
