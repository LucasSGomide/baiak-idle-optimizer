import {
  STAT_KEY_BY_ATTRIBUTE_GAME_ID,
  statKeyForAttributeGameId,
} from './rarity-attribute-stat-key.vo';

describe('statKeyForAttributeGameId', () => {
  it('should map Crit Damage to the key talents and item stats already use', () => {
    expect(statKeyForAttributeGameId(6)).toBe('critDmg');
  });

  /**
   * The thirteen other spellings the camel-caser produced and nothing summed. Each pair is the
   * decision, not a restatement of the map: the right-hand side is what
   * `talent_node_effect.effect_key` spells the same quantity.
   */
  it.each([
    [18, 'attackSpeedPct', 'Attack Speed'],
    [19, 'spellDmgPct', 'Spell Damage'],
    [2, 'defFlat', 'Defense'],
    [22, 'manaPct', 'Max Mana'],
    [24, 'mpRegenPct', 'MP Regen'],
    [12, 'absorb_fire', 'Protect Fire'],
    [13, 'absorb_earth', 'Protect Earth'],
    [14, 'absorb_energy', 'Protect Energy'],
    [15, 'absorb_ice', 'Protect Ice'],
    [16, 'absorb_holy', 'Protect Holy'],
    [17, 'absorb_death', 'Protect Death'],
    [11, 'absorb_all', 'Protect All'],
  ])('should map attribute %i (%s) to %s', (gameId, statKey) => {
    expect(statKeyForAttributeGameId(gameId)).toBe(statKey);
  });

  it('should map Frenzy onto attack speed rather than a key of its own', () => {
    expect(statKeyForAttributeGameId(26)).toBe(statKeyForAttributeGameId(18));
  });

  it('should keep Onslaught on its own unpriced key rather than folding it into another', () => {
    expect(statKeyForAttributeGameId(4)).toBe('onslaught');
  });

  it('should return undefined for an id outside the map rather than inventing a key', () => {
    expect(statKeyForAttributeGameId(99)).toBeUndefined();
  });

  it('should cover the whole rolled-attribute pool', () => {
    expect(Object.keys(STAT_KEY_BY_ATTRIBUTE_GAME_ID)).toHaveLength(32);
    expect(
      Array.from({ length: 32 }, (_, index) => statKeyForAttributeGameId(index + 1)).filter(
        (each) => each === undefined,
      ),
    ).toEqual([]);
  });
});
