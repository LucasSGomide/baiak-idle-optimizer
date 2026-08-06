/**
 * Stat keys into words a player recognises.
 *
 * **Presentation, not a rule.** The API sends `atkPct` because that is what the game's own save data
 * calls it; naming it for a human is formatting, which is exactly what `packages/web` is for.
 *
 * The names are the **game's own**, taken from `docs/knowledge-base/wiki/01-tiers-raridade.md`, which documents the
 * attribute tables the client displays. That is why absorption reads "Protect Fire" rather than
 * "Fire resistance" and experience reads "Exp": the planner and the game should not disagree about
 * what a thing is called, even where the game's wording is terse.
 *
 * A key with no entry falls back to itself. An unmapped key is a gap in this table, and showing the
 * raw key says so — inventing a label from the identifier would quietly guess at meaning.
 */

type StatLabelType = {
  label: string;
  /** Whether the effect's value is a percentage. Armour and defence are flat points. */
  isPercent: boolean;
};

const PERCENT = (label: string): StatLabelType => ({ label, isPercent: true });
const FLAT = (label: string): StatLabelType => ({ label, isPercent: false });

const ELEMENTS = ['fire', 'earth', 'energy', 'ice', 'holy', 'death', 'physical'] as const;

const ELEMENT_LABEL: Readonly<Record<string, string>> = {
  fire: 'Fire',
  earth: 'Earth',
  energy: 'Energy',
  ice: 'Ice',
  holy: 'Holy',
  death: 'Death',
  physical: 'Physical',
};

/** `dmg_fire` → "Fire Damage", `absorb_fire` → "Protect Fire" — the game's two families. */
const ELEMENT_ENTRIES: Record<string, StatLabelType> = Object.fromEntries(
  ELEMENTS.flatMap((element) => [
    [`dmg_${element}`, PERCENT(`${ELEMENT_LABEL[element]} Damage`)],
    [`absorb_${element}`, PERCENT(`Protect ${ELEMENT_LABEL[element]}`)],
    [`absorb.${element}`, PERCENT(`Protect ${ELEMENT_LABEL[element]}`)],
  ]),
);

const STAT_LABELS: Readonly<Record<string, StatLabelType>> = {
  ...ELEMENT_ENTRIES,
  dmg_all: PERCENT('All Damage'),
  absorb_all: PERCENT('Protect All'),
  protectAll: PERCENT('Protect All'),

  // Attack
  atkPct: PERCENT('Weapon Attack'),
  atk: FLAT('Weapon Attack'),
  weaponAttack: PERCENT('Weapon Attack'),
  critChance: PERCENT('Crit Chance'),
  critDmg: PERCENT('Crit Damage'),
  onslaught: PERCENT('Onslaught'),
  attackSpeedPct: PERCENT('Attack Speed'),
  attackSpeed: PERCENT('Attack Speed'),
  frenzy: PERCENT('Frenzy'),
  execute: PERCENT('Execute'),
  spellDmgPct: PERCENT('Spell Damage'),

  // Defence
  def: FLAT('Defense'),
  defFlat: FLAT('Defense'),
  armor: FLAT('Armor'),
  armorFlat: FLAT('Armor'),

  // Sustain
  lifeLeech: PERCENT('Life Leech'),
  manaLeech: PERCENT('Mana Leech'),
  hpPct: PERCENT('Max HP'),
  maxHp: FLAT('Max HP'),
  manaPct: PERCENT('Max Mana'),
  hpRegenPct: PERCENT('HP Regen'),
  hpRegen: PERCENT('HP Regen'),
  mpRegenPct: PERCENT('MP Regen'),
  spellHealPct: PERCENT('Spell Healing'),
  spellHealing: PERCENT('Spell Healing'),

  // Gains
  lootPct: PERCENT('Loot'),
  loot: PERCENT('Loot'),
  gold: PERCENT('Gold'),
  expPct: PERCENT('Exp'),
  exp: PERCENT('Exp'),

  /**
   * The `special_*` effects have no game attribute name — they are node abilities, and one key
   * covers nodes with different names per vocation (`special_precision` is Double Shot on the
   * Paladin). Each is described by what it *does*, so one label is right for every tree.
   */
  special_precision: PERCENT('Double shot chance'),
  special_slash: PERCENT('Cleave adjacent targets'),
  special_chain: FLAT('Chain to extra targets'),
  special_element_pierce: PERCENT('Ignore elemental resistance'),
  special_dodge: PERCENT('Dodge chance'),
  special_execute: PERCENT('Execute damage'),
  special_tactics: FLAT('Combat AI tactics'),
  special_momentum: PERCENT('Spell cooldown reduction chance'),
  special_gift_of_life: FLAT('Survive a lethal blow'),
  special_battle_instinct: FLAT('Defense per adjacent monster'),
};

/** The display name for a stat key, or the key itself when nothing maps it. */
export function statLabel(statKey: string): string {
  return STAT_LABELS[statKey]?.label ?? statKey;
}

/**
 * An effect as one phrase: `+1.5% Weapon Attack`, `+6 Armor`.
 *
 * The percent marker sits on the **value** and is decided per key, because the two are genuinely
 * different units — `armorFlat` really is six points of armour, not six percent of it.
 */
export function formatEffect(statKey: string, value: number): string {
  const entry = STAT_LABELS[statKey];
  const sign = value > 0 ? '+' : '';
  const unit = entry?.isPercent === true ? '%' : '';

  return `${sign}${value}${unit} ${statLabel(statKey)}`;
}

/**
 * The terms a score leans on that are **not stats** — they are names for gaps in the model, and
 * they appear inside a sentence ("This ranking leans on …"), so they read as prose rather than as
 * labels.
 */
const MODEL_TERMS: Readonly<Record<string, string>> = {
  damageModel: 'how stats turn into damage',
  executeWindowShare: 'how long a target sits under the execute threshold',
  expectedFightDurationMs: 'how long a fight lasts',
  resistances: 'what the target resists',
  incomingDamageMix: 'what the target deals damage in',
  effectiveHp: 'how much health the target has',
};

/** A model term as prose, or the stat's display name when the term names a stat. */
export function uncertaintyLabel(term: string): string {
  return MODEL_TERMS[term] ?? statLabel(term);
}
