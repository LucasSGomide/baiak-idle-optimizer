import { HttpResponse, http } from 'msw';

import { getBossCatalogControllerBossesMockHandler } from '@/api/generated/bosses/bosses.msw';

import type { Boss, BossCatalog, BossResist } from '../types/boss.type';

/**
 * Builders for the boss shapes, typed as the generated contract so an API change breaks the
 * fixtures at compile time rather than leaving tests green against a stale shape.
 */

/** Every element at zero — what the 61 bosses declaring no negative resist look like. */
export const flatResists: BossResist[] = [
  { element: 'physical', value: 0 },
  { element: 'energy', value: 0 },
  { element: 'earth', value: 0 },
  { element: 'fire', value: 0 },
  { element: 'ice', value: 0 },
  { element: 'holy', value: 0 },
  { element: 'death', value: 0 },
];

/** Oberon: the one boss whose effective HP is checked against the in-game bosstiary. */
export function aBoss(overrides: Partial<Boss> = {}): Boss {
  return {
    bossId: 1,
    gameKey: 'grand_master_oberon',
    name: 'Grand Master Oberon',
    minLevel: 100,
    rarity: 'archfoe',
    summonCount: 4,
    baseHp: 60_000,
    effectiveHp: 270_000,
    exp: 30_000,
    dmgMin: 400,
    dmgMax: 900,
    deals: ['physical', 'holy'],
    resists: [...flatResists],
    loot: [
      { itemKey: 'falcon shield', chance: 600, dropPercent: 0.6, maxAmount: null },
      { itemKey: 'falcon coif', chance: 800, dropPercent: 0.8, maxAmount: null },
      { itemKey: 'falcon escutcheon', chance: 1_000, dropPercent: 1, maxAmount: null },
      { itemKey: 'gold token', chance: 4_000, dropPercent: 4, maxAmount: 2 },
      { itemKey: 'gold coin', chance: 65_300, dropPercent: 65.3, maxAmount: 100 },
    ],
    summons: [
      { position: 0, monsterId: 2, gameKey: 'falcon_knight', name: 'Falcon Knight' },
      { position: 1, monsterId: 3, gameKey: 'falcon_paladin', name: 'Falcon Paladin' },
    ],
    ...overrides,
  };
}

/** Shadowpelt: level 5, no summons — the shape 93 of the 96 have. */
export function aLonelyBoss(overrides: Partial<Boss> = {}): Boss {
  return aBoss({
    bossId: 2,
    gameKey: 'shadowpelt',
    name: 'Shadowpelt',
    minLevel: 5,
    rarity: 'nemesis',
    summonCount: null,
    baseHp: 3_200,
    effectiveHp: 14_400,
    exp: 900,
    deals: ['death'],
    summons: [],
    loot: [{ itemKey: 'shadow herb', chance: 2_000, dropPercent: 2, maxAmount: null }],
    ...overrides,
  });
}

/** The catalog as the API orders it: min level ascending. */
export function aBossCatalog(overrides: Partial<BossCatalog> = {}): BossCatalog {
  return { bosses: [aLonelyBoss(), aBoss()], ...overrides };
}

export function bossesHandler(catalog: BossCatalog) {
  return getBossCatalogControllerBossesMockHandler(catalog);
}

/**
 * The endpoint failing. Orval's handlers only ever produce a 200, so an error state needs a
 * hand-written one — that is the whole reason this is not `server.use(generatedHandler(...))`.
 */
export function bossesErrorHandler() {
  return http.get('*/bosses', () => HttpResponse.json({ message: 'boom' }, { status: 500 }));
}
