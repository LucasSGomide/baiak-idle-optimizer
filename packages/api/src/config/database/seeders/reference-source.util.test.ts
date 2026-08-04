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

describe('loadReferenceSources', () => {
  it('should return spells alongside the other committed sources', () => {
    expect(Object.keys(loadReferenceSources()).sort()).toEqual([
      'bosses',
      'hunts',
      'items',
      'monsters',
      'resistConflicts',
      'serverConfig',
      'spells',
      'talentTrees',
    ]);
  });
});
