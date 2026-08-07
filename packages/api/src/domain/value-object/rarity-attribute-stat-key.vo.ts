/**
 * `rarity_attribute.game_id` → the stat key the rest of the system already spells it with.
 *
 * **Why a map and not a derivation.** This used to camel-case the attribute's *display name*, so
 * `Crit Damage` became `critDamage` while talents, item stats and imbuements all spelled the same
 * quantity `critDmg`. Nothing summed the two, and 14 of the 32 attributes were consequently worth
 * zero to every scorer. A display name is a label; `game_id` is the identifier, and it is what
 * `rarity_attribute` and the game's own `{id, level}` payload key on.
 *
 * **The talent vocabulary wins.** Where two spellings existed, the right-hand side here is the one
 * `talent_node_effect.effect_key` uses — it is the largest and the one `FLAT_WEIGHTS` was written
 * against. That is why `Max HP` is `hpPct` rather than `maxHp` and `Spell Healing` is `spellHealPct`
 * rather than `spellHealing`: the wiki records both as percentages, and a percentage summed into a
 * flat key is wrong in a way that looks plausible.
 *
 * Every entry is a decision. Two are worth naming:
 *
 * - **`Frenzy` is attack speed.** `wiki/01-tiers-raridade.md:49` — "adds to the same place as
 *   Attack Speed". So it is a rename, not a missing weight, and it inherits `attackSpeedPct`.
 * - **`Onslaught` genuinely has no counterpart.** A fatal-blow proc worth +60%; `combat_event.fatal`
 *   is false on every loaded capture, so there is nothing to measure a weight against. It keeps its
 *   own key and is reported unweighted rather than being given a guessed number.
 *
 * Superseded by roadmap 40's `stat_key` registry — kept in one place so that lifts it wholesale.
 */
export const STAT_KEY_BY_ATTRIBUTE_GAME_ID: Readonly<Record<number, string>> = {
  1: 'atkPct', // Weapon Attack, +1%/level — the same term a weapon upgrade adds to
  2: 'defFlat', // Defense, +2 flat
  3: 'armorFlat', // Armor, +1 flat
  4: 'onslaught', // no counterpart anywhere — deliberately unpriced, see above
  5: 'critChance',
  6: 'critDmg', // was `critDamage`: the collision this item opens with
  7: 'lifeLeech',
  8: 'manaLeech',
  9: 'lootPct',
  10: 'expPct',
  11: 'absorb_all', // Protect All, +0.17%/level against all six — expanded per element
  12: 'absorb_fire',
  13: 'absorb_earth',
  14: 'absorb_energy',
  15: 'absorb_ice',
  16: 'absorb_holy',
  17: 'absorb_death',
  18: 'attackSpeedPct',
  19: 'spellDmgPct',
  20: 'spellHealPct',
  21: 'hpPct', // Max HP is +0.5%/level, not flat points
  22: 'manaPct', // likewise Max Mana
  23: 'hpRegenPct',
  24: 'mpRegenPct', // priced by no objective yet, same as the two talents that emit it
  25: 'execute',
  26: 'attackSpeedPct', // Frenzy — the same stat under a second name, see above
  27: 'dmg_fire',
  28: 'dmg_earth',
  29: 'dmg_energy',
  30: 'dmg_ice',
  31: 'dmg_holy',
  32: 'dmg_death',
};

/**
 * The stat key a rolled attribute contributes to, or `undefined` when the id is not in the map.
 *
 * Undefined is not a fallback — deriving a key from whatever the row happened to be called is the
 * defect this replaced. A newly seeded attribute has to be added here deliberately, and until it is,
 * flattening reports it rather than inventing a fifteenth key nothing sums.
 */
export function statKeyForAttributeGameId(gameId: number): string | undefined {
  return STAT_KEY_BY_ATTRIBUTE_GAME_ID[gameId];
}
