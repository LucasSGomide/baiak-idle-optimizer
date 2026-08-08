import { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import { ImbuementTier } from '../../domain/value-object/imbuement-tier.enum';
import { StatSource } from '../../domain/value-object/stat-source.enum';
import { Tier } from '../../domain/value-object/tier.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type { CharacterDao, CharacterReadModel, PartyMemberReadModel } from './character.dao';

/** The party the reference captures were recorded with — paladin in slot 0, druid in slot 1. */
export const mockPartyMembers: PartyMemberReadModel[] = [
  { characterId: 7, name: 'Finório', vocation: Vocation.PALADIN },
  { characterId: 9, name: 'Finéco', vocation: Vocation.DRUID },
];

const defaultCharacterReadModel: CharacterReadModel = {
  gameId: 'any-game-id',
  name: 'any-name',
  vocation: Vocation.PALADIN,
  snapshot: {
    capturedAt: new Date('2026-01-01T00:00:00.000Z'),
    // Deliberately later than `capturedAt`: a test that passes with the two equal proves nothing
    // about which field it read.
    lastSeenAt: new Date('2026-01-02T00:00:00.000Z'),
    level: 120,
    skills: { distance: 95 },
    talents: [{ nodeGameKey: 'p_might', nodeName: 'Might', rank: 10 }],
    equipment: [
      {
        slot: EquipSlot.WEAPON,
        itemGameKey: 'falcon bow',
        tier: Tier.EPIC,
        attributes: [{ attributeGameId: 5, name: 'Crit Chance', level: 3 }],
        imbuements: [
          { imbuementGameId: 'vampirism', tier: ImbuementTier.INTRICATE, msRemaining: 3_600_000 },
        ],
      },
    ],
    stats: [{ statKey: 'atkPct', value: 15, source: StatSource.TALENT }],
  },
};

export function mockCharacterReadModelFactory(overrides?: Partial<CharacterReadModel>): {
  mockCharacterReadModel: CharacterReadModel;
} {
  return { mockCharacterReadModel: { ...defaultCharacterReadModel, ...overrides } };
}

export function mockCharacterDaoFactory() {
  const { mockCharacterReadModel } = mockCharacterReadModelFactory();

  const mockCharacterDao: jest.Mocked<CharacterDao> = {
    listWithLatestSnapshot: jest.fn().mockResolvedValue([mockCharacterReadModel]),
    listPartyMembers: jest.fn().mockResolvedValue(mockPartyMembers),
    listSnapshotBrackets: jest.fn().mockResolvedValue([]),
  };

  return { mockCharacterDao };
}
