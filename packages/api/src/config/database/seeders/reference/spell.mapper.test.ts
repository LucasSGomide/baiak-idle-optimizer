import type { SourceSpell } from '../reference-source.type';
import { elementFromWords, groupCooldownMs, groupFromType, toSpellValues } from './spell.mapper';

function mockSource(overrides: Partial<SourceSpell> = {}): SourceSpell {
  return {
    words: 'exori dir san',
    name: 'Divine Empowerment',
    vocs: ['paladin'],
    level: 100,
    mana: 200,
    cd: 6_000,
    type: 'strike',
    ...overrides,
  };
}

describe('elementFromWords', () => {
  it.each([
    ['exori dir san', 'holy'],
    ['exevo gran mas flam', 'fire'],
    ['exevo gran mas frigo', 'ice'],
    ['exevo gran mas tera', 'earth'],
    ['exevo gran mas vis', 'energy'],
    ['exevo max mort', 'death'],
    ['exura sio', 'healing'],
  ])('should read %p as %p', (words, element) => {
    expect(elementFromWords(words)).toBe(element);
  });

  // Ethereal Spear carries no fragment at all, so a Paladin's kit is split across two elements.
  it.each(['exori con', 'exori gran con'])('should read %p as physical, not holy', (words) => {
    expect(elementFromWords(words)).toBe('physical');
  });

  it('should let the damage fragment win over exura on a healing-shaped word', () => {
    expect(elementFromWords('exura gran san')).toBe('holy');
  });
});

describe('groupFromType', () => {
  it.each([
    ['heal', 'heal', 1_000],
    ['support', 'support', 2_000],
    ['strike', 'attack', 2_000],
    ['area', 'attack', 2_000],
  ])('should put a %p spell in the %p group on a %pms cooldown', (type, group, cooldown) => {
    expect(groupFromType(type)).toBe(group);
    expect(groupCooldownMs(groupFromType(type))).toBe(cooldown);
  });

  it('should default an unrecognised type to the attack group rather than throwing', () => {
    expect(groupFromType('something-the-bundle-added')).toBe('attack');
  });
});

describe('toSpellValues', () => {
  it('should map a source row onto the insert values, deriving element and group', () => {
    expect(toSpellValues(mockSource())).toEqual({
      words: 'exori dir san',
      name: 'Divine Empowerment',
      vocs: ['paladin'],
      element: 'holy',
      level: 100,
      manaCost: 200,
      cooldownMs: 6_000,
      groupCooldownMs: 2_000,
      groupName: 'attack',
      goldCost: null,
    });
  });

  it('should carry the rune gold cost through', () => {
    const values = toSpellValues(mockSource({ words: 'adori mas flam', goldCost: 64 }));

    expect(values.goldCost).toBe(64);
  });

  it('should never normalise the words — the cast_event join is on the raw string', () => {
    const values = toSpellValues(mockSource({ words: 'exevo gran mas tera' }));

    expect(values.words).toBe('exevo gran mas tera');
  });
});
