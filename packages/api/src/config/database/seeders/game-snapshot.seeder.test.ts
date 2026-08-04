import {
  canonicalJson,
  snapshotBundleUrl,
  snapshotFetchedAt,
  sourcesSha256,
} from './game-snapshot.seeder';
import type { ReferenceSources } from './reference-source.type';

function makeSut() {
  const mockSources = {
    serverConfig: {
      _fetched: '2026-07-24T22:47:39.304228+00:00',
      'adminConfig.monsterMult': { config: { monster: { hp: 200, exp: 100 } } },
      'adminConfig.events': { events: [{ id: 'ev_any', name: 'Bonus Skill' }] },
    },
    monsters: {
      _source: 'https://baiakidle.com/jogar/assets/index-Bso2MvjM.js',
      monsters: { dragon: { name: 'Dragon', hp: 1000, exp: 700 } },
    },
    hunts: { hunts: [{ id: 'troll-cave', name: 'Troll Cave', minLevel: 1, monsters: ['troll'] }] },
    bosses: {
      bosses: [
        { id: 'oberon', name: 'Oberon', minLevel: 100, bossKey: 'oberon', rarity: 'archfoe' },
      ],
    },
    resistConflicts: { conflicts: [{ monster: 'dragon', dropped_from_base: { fire: 100 } }] },
    items: { items: { 'gold coin': { value: 1, abbr: 'GP' } } },
    spells: {
      spells: [
        {
          words: 'exori dir san',
          name: 'Divine Empowerment',
          vocs: ['paladin'],
          level: 100,
          mana: 200,
          cd: 6000,
          type: 'strike',
        },
      ],
    },
    imbuements: {
      tiers: ['basic', 'intricate', 'powerful'],
      tier_costs: [7500, 60000, 250000],
      crit_chance_bonus: 5,
      duration_ms: 86400000,
      imbuements: [
        {
          key: 'vampirism',
          name: 'Vampirism',
          cat: 'life leech',
          kind: 'leech-life',
          values: [5, 10, 25],
        },
      ],
    },
    talentTrees: { K: { name: 'Knight', full_tree_cost: 100, nodes: {} } },
  } satisfies ReferenceSources;

  return { sut: sourcesSha256, mockSources };
}

/** The same data, parsed with every object key in the opposite order. */
function reorderKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map(reorderKeys) as T;

  if (value !== null && typeof value === 'object') {
    const reversed = Object.entries(value as Record<string, unknown>).reverse();

    return Object.fromEntries(reversed.map(([key, item]) => [key, reorderKeys(item)])) as T;
  }

  return value;
}

describe('canonicalJson', () => {
  it('should serialise two key orderings of the same object identically', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
    );
  });

  it('should preserve array order, which is meaningful in every source', () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });
});

describe('sourcesSha256', () => {
  it('should be stable across key ordering differences in the parsed sources', () => {
    const { sut, mockSources } = makeSut();

    expect(sut(reorderKeys(mockSources))).toBe(sut(mockSources));
  });

  it('should change when any source payload changes', () => {
    const { sut, mockSources } = makeSut();

    const changed = {
      ...mockSources,
      monsters: {
        ...mockSources.monsters,
        monsters: { dragon: { ...mockSources.monsters.monsters.dragon, hp: 1001 } },
      },
    };

    expect(sut(changed)).not.toBe(sut(mockSources));
  });

  it('should ignore the extractor provenance keys, which change without the game changing', () => {
    const { sut, mockSources } = makeSut();

    const refetched = {
      ...mockSources,
      serverConfig: { ...mockSources.serverConfig, _fetched: '2026-07-26T10:00:00+00:00' },
      monsters: { ...mockSources.monsters, _source: 'https://baiakidle.com/other-bundle.js' },
    };

    expect(sut(refetched)).toBe(sut(mockSources));
  });
});

describe('snapshotBundleUrl', () => {
  it('should read the bundle URL the extractor stamped onto the monster payload', () => {
    const { mockSources } = makeSut();

    expect(snapshotBundleUrl(mockSources)).toBe(mockSources.monsters._source);
  });

  it('should reject sources whose monster payload carries no bundle URL', () => {
    const { mockSources } = makeSut();

    expect(() => snapshotBundleUrl({ ...mockSources, monsters: { monsters: {} } })).toThrow(
      '_source',
    );
  });
});

describe('snapshotFetchedAt', () => {
  it('should parse the server config fetch timestamp', () => {
    const { mockSources } = makeSut();

    expect(snapshotFetchedAt(mockSources).toISOString()).toBe('2026-07-24T22:47:39.304Z');
  });

  it('should reject sources whose server config carries no parseable timestamp', () => {
    const { mockSources } = makeSut();
    const serverConfig = { ...mockSources.serverConfig, _fetched: 'not-a-timestamp' };

    expect(() => snapshotFetchedAt({ ...mockSources, serverConfig })).toThrow('_fetched');
  });
});
