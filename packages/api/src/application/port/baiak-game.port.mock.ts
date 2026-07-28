import type { BaiakGamePort, ParsedCharacter } from './baiak-game.port';

const defaultParsedCharacter: ParsedCharacter = {
  gameId: 'any-game-id',
  name: 'any-name',
  vocation: 'paladin',
  level: 120,
  skills: { magic: 22, distance: 95 },
  treeRanks: { p_might: 10, p_aim: 5 },
  equipment: [
    {
      slot: 'weapon',
      itemGameKey: 'falcon bow',
      tier: 3,
      attributes: [
        { attributeGameId: 5, level: 3 },
        { attributeGameId: 18, level: 2 },
      ],
      imbuements: [
        { gameId: 'strike', tier: 3, msRemaining: 7_200_000 },
        { gameId: 'vampirism', tier: 2, msRemaining: 3_600_000 },
      ],
    },
    {
      slot: 'helmet',
      itemGameKey: 'golden helmet',
      tier: 0,
      attributes: [],
      imbuements: [],
    },
  ],
  volatile: { exp: 1_234_567, gold: 89_000, stamina: 2_520 },
};

export function mockParsedCharacterFactory(overrides?: Partial<ParsedCharacter>): {
  mockParsedCharacter: ParsedCharacter;
} {
  return { mockParsedCharacter: { ...defaultParsedCharacter, ...overrides } };
}

export function mockBaiakGamePortFactory() {
  const { mockParsedCharacter } = mockParsedCharacterFactory();

  const mockBaiakGamePort: jest.Mocked<BaiakGamePort> = {
    listCharacters: jest.fn().mockResolvedValue([mockParsedCharacter]),
  };

  return { mockBaiakGamePort };
}
