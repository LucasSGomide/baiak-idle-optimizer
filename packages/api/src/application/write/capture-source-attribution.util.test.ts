import { mockMissileAbilities } from '../dao/missile-ability.dao.mock';
import { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import type { FxCastType, FxHitType, FxProjectileType } from './capture-frame.mapper';
import { attributeSources } from './capture-source-attribution.util';

const AT_MS = 1786065012924;

/** The two ids the fixtures use: 38 is `exori dir san`, 37 is the paladin's basic attack. */
const SPELL_MISSILE_ID = 38;
const BASIC_MISSILE_ID = 37;
const SPELL_WORDS = 'exori dir san';

function makeProjectile(props?: Partial<FxProjectileType>): FxProjectileType {
  return {
    missileId: SPELL_MISSILE_ID,
    fromX: 13,
    fromY: 4,
    toX: 7,
    toY: 3,
    at: new Date(AT_MS),
    ...props,
  };
}

function makeHit(props?: Partial<FxHitType>): FxHitType {
  return {
    targetId: 336,
    x: 7,
    y: 3,
    amount: 1067,
    crit: false,
    element: 'holy',
    at: new Date(AT_MS + 2),
    ...props,
  };
}

function makeCast(props?: Partial<FxCastType>): FxCastType {
  return {
    slot: 1,
    words: SPELL_WORDS,
    cdMs: 4000,
    gcdMs: 2000,
    group: 'attack',
    at: new Date(AT_MS - 3),
    ...props,
  };
}

/** The measured map, as the seeder writes it and the DAO returns it. */
const MAP = mockMissileAbilities;

function abilityIdFor(missileId: number): number {
  const row = MAP.find((each) => each.missileId === missileId);

  if (row === undefined) throw new Error(`The fixture map has no missile id ${missileId}`);

  return row.id;
}

describe('attributeSources', () => {
  it('should attribute a spell when its casts and its missiles are equal in count and in order', () => {
    const projectiles = [
      makeProjectile({ at: new Date(AT_MS) }),
      makeProjectile({ at: new Date(AT_MS + 4_000) }),
    ];
    const hit = makeHit();

    const attributed = attributeSources({
      projectiles,
      hits: [hit, makeHit({ at: new Date(AT_MS + 4_002) })],
      casts: [makeCast(), makeCast({ at: new Date(AT_MS + 3_997) })],
      map: MAP,
    });

    expect(attributed.size).toBe(2);
    expect(attributed.get(hit)).toEqual({
      sourceKind: CombatSourceKind.SPELL,
      abilityId: abilityIdFor(SPELL_MISSILE_ID),
    });
  });

  it('should leave the whole group unattributed when the counts disagree', () => {
    const projectiles = [
      makeProjectile({ at: new Date(AT_MS) }),
      makeProjectile({ at: new Date(AT_MS + 4_000) }),
    ];

    const attributed = attributeSources({
      projectiles,
      hits: [makeHit(), makeHit({ at: new Date(AT_MS + 4_002) })],
      // One cast against two projectiles: a prefix match would attribute the first and is exactly
      // the guess this rule refuses.
      casts: [makeCast()],
      map: MAP,
    });

    expect(attributed.size).toBe(0);
  });

  it('should leave a group unattributed when equal counts do not line up in time', () => {
    const attributed = attributeSources({
      projectiles: [makeProjectile()],
      hits: [makeHit()],
      // The right count and the wrong instant — a coincidence, not the same event twice.
      casts: [makeCast({ at: new Date(AT_MS - 5_000) })],
      map: MAP,
    });

    expect(attributed.size).toBe(0);
  });

  /**
   * The failure worth not repeating: nearest-preceding-cast returned `exura sio` for 37–64% of
   * every missile id, because the healer's 65 casts blanket the timeline (explorations/08).
   */
  it('should never attribute a missile to a healer casting across the whole timeline', () => {
    const healerCasts = Array.from({ length: 60 }, (_each, index) =>
      makeCast({ slot: 2, words: 'exura sio', at: new Date(AT_MS - 30_000 + index * 1_000) }),
    );
    const hit = makeHit();

    const attributed = attributeSources({
      projectiles: [makeProjectile()],
      hits: [hit],
      // Every one of them is nearer to the projectile than nothing, and none of them is its cast.
      casts: healerCasts,
      map: MAP,
    });

    expect(attributed.get(hit)).toBeUndefined();
  });

  it('should attribute a basic attack on the map alone, since nothing casts a swing', () => {
    const hit = makeHit({ x: 5, y: 4, element: 'physical' });

    const attributed = attributeSources({
      projectiles: [makeProjectile({ missileId: BASIC_MISSILE_ID, toX: 5, toY: 4 })],
      hits: [hit],
      casts: [],
      map: MAP,
    });

    expect(attributed.get(hit)).toEqual({
      sourceKind: CombatSourceKind.BASIC,
      abilityId: abilityIdFor(BASIC_MISSILE_ID),
    });
  });

  it('should carry the amount of the hit on the tile the projectile flew to', () => {
    const landed = makeHit({ x: 7, y: 3, amount: 932 });
    const elsewhere = makeHit({ x: 1, y: 1, amount: 111 });

    const attributed = attributeSources({
      projectiles: [makeProjectile()],
      hits: [elsewhere, landed],
      casts: [makeCast()],
      map: MAP,
    });

    expect([...attributed.keys()]).toEqual([landed]);
  });

  it.each([
    ['outside the 400 ms window', { at: new Date(AT_MS + 401) }],
    ['on a different tile', { x: 9, y: 9 }],
  ])('should not join a hit %s', (_case, difference) => {
    const attributed = attributeSources({
      projectiles: [makeProjectile()],
      hits: [makeHit(difference)],
      casts: [makeCast()],
      map: MAP,
    });

    expect(attributed.size).toBe(0);
  });

  it('should join a hit at the edge of the window', () => {
    const hit = makeHit({ at: new Date(AT_MS + 400) });

    const attributed = attributeSources({
      projectiles: [makeProjectile()],
      hits: [hit],
      casts: [makeCast()],
      map: MAP,
    });

    expect(attributed.get(hit)).toBeDefined();
  });

  it('should give one hit to one projectile rather than reusing it', () => {
    const hit = makeHit();

    const attributed = attributeSources({
      projectiles: [makeProjectile(), makeProjectile({ at: new Date(AT_MS + 1) })],
      hits: [hit],
      casts: [makeCast(), makeCast({ at: new Date(AT_MS - 2) })],
      map: MAP,
    });

    expect(attributed.size).toBe(1);
  });

  it('should attribute nothing for a missile id the map has never seen', () => {
    const attributed = attributeSources({
      // Id 15 matched neither cast nor swing in the diagnostic and is deliberately unseeded.
      projectiles: [makeProjectile({ missileId: 15 })],
      hits: [makeHit()],
      casts: [makeCast()],
      map: MAP,
    });

    expect(attributed.size).toBe(0);
  });

  /**
   * The knight. 255 physical and 255 ice hits against 70 swings and 72 `exori` casts, and no
   * projectile for any of them — melee has no missile and this rule cannot give it one.
   */
  it('should attribute nothing for a melee character, whose hits have no projectile', () => {
    const attributed = attributeSources({
      projectiles: [],
      hits: [makeHit(), makeHit({ element: 'ice', at: new Date(AT_MS + 1) })],
      casts: [makeCast({ words: 'exori' }), makeCast({ words: 'exori', at: new Date(AT_MS + 1) })],
      map: MAP,
    });

    expect(attributed.size).toBe(0);
  });

  it('should attribute nothing when the map has not been seeded', () => {
    const attributed = attributeSources({
      projectiles: [makeProjectile()],
      hits: [makeHit()],
      casts: [makeCast()],
      map: [],
    });

    expect(attributed.size).toBe(0);
  });
});
