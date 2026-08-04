import { ImbuementTier } from '../../../domain/value-object/imbuement-tier.enum';
import { VOCATION_VALUES } from '../schemas/enums.schema';
import { loadReferenceSources } from './reference-source.util';

/**
 * `data/spells.json` is committed extraction output, so it is checked the way a fixture is: the
 * shape the seeder relies on, and the exact strings the capture join depends on.
 *
 * `words` is the one field with no tolerance — `cast_event.words` joins on it raw. A trimmed,
 * title-cased or accent-stripped value would silently produce zero rows and read as "the character
 * never cast anything", so the observed capture strings are asserted verbatim.
 */
describe('spell source file', () => {
  const { spells } = loadReferenceSources().spells;

  it('should carry the whole spell book', () => {
    expect(spells).toHaveLength(107);
  });

  it('should populate every field the seeder maps', () => {
    const incomplete = spells.filter(
      (spell) =>
        spell.words.length === 0 ||
        spell.name.length === 0 ||
        spell.vocs.length === 0 ||
        !Number.isFinite(spell.level) ||
        !Number.isFinite(spell.mana) ||
        !Number.isFinite(spell.cd),
    );

    expect(incomplete).toEqual([]);
  });

  it('should only name vocations the Vocation enum has', () => {
    const known: readonly string[] = VOCATION_VALUES;
    const unknown = [...new Set(spells.flatMap((spell) => spell.vocs))].filter(
      (voc) => !known.includes(voc),
    );

    expect(unknown).toEqual([]);
  });

  it('should keep words unique — it is the natural key', () => {
    const words = spells.map((spell) => spell.words);

    expect(new Set(words).size).toBe(words.length);
  });

  // Every incantation observed in the two reference captures, byte-for-byte.
  it.each([
    'exori dir san',
    'exevo mas san',
    'exori con',
    'exori gran con',
    'utori san',
    'adori mas flam',
    'exura sio',
    'exori flam',
    'exori gran tera',
    'exevo gran mas tera',
    'exevo gran mas frigo',
  ])('should carry the captured incantation %p verbatim', (words) => {
    expect(spells.map((spell) => spell.words)).toContain(words);
  });

  it('should drop the dmg and heal closures rather than stringify them', () => {
    const withFormula = spells.filter((spell) => 'dmg' in spell || 'heal' in spell);

    expect(withFormula).toEqual([]);
  });

  it('should price the runes and nothing else', () => {
    const priced = spells.filter((spell) => typeof spell.goldCost === 'number');

    expect(priced).toHaveLength(16);
    expect(priced.every((spell) => spell.words.startsWith('ad'))).toBe(true);
  });
});

/**
 * `data/imbuements.json` carries the bundle's 22 imbuements against a three-rung tier ladder; the
 * 66 (imbuement, tier) rows are the mapper's cross-product, not the file's.
 *
 * `cat` is the join surface. It has to match `item.imb.cats` exactly — a category string that does
 * not returns no rows rather than erroring, and every item silently looks un-imbuable.
 */
describe('imbuement source file', () => {
  const source = loadReferenceSources().imbuements;
  const { imbuements } = source;

  it('should carry all 22 imbuements', () => {
    expect(imbuements).toHaveLength(22);
    expect(new Set(imbuements.map((row) => row.key)).size).toBe(22);
  });

  it('should name the three ImbuementTier tiers, in ladder order', () => {
    expect(source.tiers).toEqual(Object.values(ImbuementTier));
  });

  it('should price the ladder at 7,500 / 60,000 / 250,000 gold', () => {
    expect(source.tier_costs).toEqual([7_500, 60_000, 250_000]);
  });

  it('should last 24 hours of hunt time', () => {
    expect(source.duration_ms).toBe(86_400_000);
  });

  it('should give every imbuement one value per tier', () => {
    const wrong = imbuements.filter((row) => row.values.length !== source.tiers.length);

    expect(wrong).toEqual([]);
  });

  it('should raise every imbuement strictly from basic to intricate to powerful', () => {
    const notIncreasing = imbuements.filter(
      (row) =>
        !row.values.every(
          (value, index) => index === 0 || value > (row.values[index - 1] as number),
        ),
    );

    expect(notIncreasing).toEqual([]);
  });

  it('should cover every imbuement category the item catalog references, and no other', () => {
    const { items } = loadReferenceSources().items;
    const fromItems = new Set(Object.values(items).flatMap((item) => item.imb?.cats ?? []));
    const fromImbuements = new Set(imbuements.map((row) => row.cat));

    expect([...fromImbuements].sort()).toEqual([...fromItems].sort());
  });

  /**
   * The five elemental-damage imbuements share one category, which is why the key is per-imbuement
   * and never per-category.
   */
  it('should let several imbuements share the elemental damage category', () => {
    const shared = imbuements.filter((row) => row.cat === 'elemental damage');

    expect(shared.map((row) => row.key).sort()).toEqual([
      'electrify',
      'frost',
      'reap',
      'scorch',
      'venom',
    ]);
  });

  it('should carry an element on every elemental imbuement and a skill on every skillboost', () => {
    const missingElement = imbuements.filter(
      (row) => ['elemdmg', 'protect'].includes(row.kind) && row.element === undefined,
    );
    const missingSkill = imbuements.filter(
      (row) => row.kind === 'skill' && row.skill === undefined,
    );

    expect(missingElement).toEqual([]);
    expect(missingSkill).toEqual([]);
  });

  // Strike's crit chance is the one effect the per-tier `values` array cannot express.
  it('should carry the flat crit-chance bonus beside the table', () => {
    expect(source.crit_chance_bonus).toBe(5);
    expect(imbuements.filter((row) => row.kind === 'crit')).toHaveLength(1);
  });
});

describe('loadReferenceSources', () => {
  it('should return spells and imbuements alongside the other committed sources', () => {
    expect(Object.keys(loadReferenceSources()).sort()).toEqual([
      'bosses',
      'hunts',
      'imbuements',
      'items',
      'monsters',
      'resistConflicts',
      'serverConfig',
      'spells',
      'talentTrees',
    ]);
  });
});
