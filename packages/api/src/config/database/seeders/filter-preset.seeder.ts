import { sql } from 'drizzle-orm';

import { filterPreset } from '../schemas/filter-preset.schema';
import type { SeederContext } from './static-data.seeder';

/**
 * The named filters the talent planner ranks a tree under.
 *
 * Like `stat-calibration.seeder.ts` and unlike everything under `reference/`, this is **not** parsed
 * out of `data/*.json` — the game publishes no such thing. It is seeded rather than written as a
 * constant so that **adding a filter never touches `packages/web`**: the screen renders whatever the
 * list endpoint returns, so a new preset is this file plus a re-seed.
 *
 * For the same reason it ignores `snapshotId`. A game deploy does not invalidate "a Paladin might
 * want to rank for holy damage"; a patch that changes which stats a tree even offers gets these
 * edited deliberately.
 *
 * **Every emphasis value is a proportion, not a measurement.** The multiplier says how much of this
 * filter's attention a stat gets; what a point of it is *worth* comes from `stat_calibration` and
 * the resistance law underneath. Nothing here is calibrated, and roadmap 33's second blocker stands:
 * sanity-check a preset against the three docs in `docs/knowledge-base/builds/` rather than trusting the ranking it
 * produces. The stat keys are exactly those the five trees emit — see
 * `.claude/skills/tibia-idle-build/scripts/nodes.json`; a key no tree carries is dead weight.
 *
 * The five bare `PlannerObjective` values are **not** seeded. They are `FilterPreset.forObjective`,
 * and `FilterPresetSet.listFor` appends them to every vocation — rows carrying an emphasis of 1 for
 * each `FLAT_WEIGHTS` key would be a second copy of that table, drifting the first time either moved.
 */

const PRESETS = [
  // ── Knight ──────────────────────────────────────────────────────────────────────────────────
  {
    key: 'knight_physical',
    vocation: 'knight' as const,
    name: 'Physical damage',
    description: 'Raw physical output — attack, damage and the speed to land it',
    objective: 'dps' as const,
    emphasis: { atkPct: 1, dmg_physical: 1, attackSpeedPct: 0.6, critChance: 0.5, critDmg: 0.3 },
  },
  {
    key: 'knight_tank',
    vocation: 'knight' as const,
    name: 'Tank',
    description: 'Staying alive at the front — health, armour and absorption',
    objective: 'ehp' as const,
    emphasis: {
      hpPct: 1,
      armorFlat: 1,
      defFlat: 0.6,
      absorb_all: 1,
      absorb_fire: 0.5,
      absorb_energy: 0.5,
      absorb_ice: 0.5,
      absorb_death: 0.5,
    },
  },
  {
    key: 'knight_sustain',
    vocation: 'knight' as const,
    name: 'Sustain',
    description: 'Holding health through a fight without a healer',
    objective: 'sustain' as const,
    emphasis: { lifeLeech: 1, hpRegenPct: 0.8 },
  },
  {
    key: 'knight_crit',
    vocation: 'knight' as const,
    name: 'Crit',
    description: 'Critical rate and multiplier ahead of flat damage',
    objective: 'dps' as const,
    emphasis: { critChance: 1, critDmg: 1, atkPct: 0.5, dmg_physical: 0.5 },
  },

  // ── Paladin ─────────────────────────────────────────────────────────────────────────────────
  {
    key: 'paladin_holy',
    vocation: 'paladin' as const,
    name: 'Holy damage',
    description: 'Holy damage and the spell power behind it',
    objective: 'dps' as const,
    emphasis: { dmg_holy: 1, spellDmgPct: 0.8, atkPct: 0.6, critChance: 0.4 },
  },
  {
    key: 'paladin_physical',
    vocation: 'paladin' as const,
    name: 'Physical damage',
    description: 'Bolt and spear output rather than holy',
    objective: 'dps' as const,
    emphasis: { dmg_physical: 1, atkPct: 1, attackSpeedPct: 0.6, critChance: 0.4 },
  },
  {
    key: 'paladin_crit',
    vocation: 'paladin' as const,
    name: 'Crit',
    description: 'Critical rate and multiplier ahead of flat damage',
    objective: 'dps' as const,
    emphasis: { critChance: 1, critDmg: 1, atkPct: 0.5 },
  },
  {
    key: 'paladin_attack_speed',
    vocation: 'paladin' as const,
    name: 'Attack speed',
    description: 'More attacks per second. Note that attack speed measured no damage gain at all',
    objective: 'dps' as const,
    emphasis: { attackSpeedPct: 1, atkPct: 0.5 },
  },
  {
    key: 'paladin_survivability',
    vocation: 'paladin' as const,
    name: 'Survivability',
    description: 'Health and absorption for a ranged position',
    objective: 'ehp' as const,
    emphasis: { hpPct: 1, defFlat: 0.8, absorb_all: 1, absorb_holy: 0.5, absorb_death: 0.5 },
  },
  {
    key: 'paladin_farming',
    vocation: 'paladin' as const,
    name: 'Farming',
    description: 'Gold and loot yield. Rank for experience with the Experience filter',
    objective: 'gold_per_hour' as const,
    emphasis: { lootPct: 1 },
  },

  // ── Sorcerer ────────────────────────────────────────────────────────────────────────────────
  {
    key: 'sorcerer_fire',
    vocation: 'sorcerer' as const,
    name: 'Fire damage',
    description: 'Fire spells and the spell power behind them',
    objective: 'dps' as const,
    emphasis: { dmg_fire: 1, spellDmgPct: 1, critChance: 0.4 },
  },
  {
    key: 'sorcerer_energy',
    vocation: 'sorcerer' as const,
    name: 'Energy damage',
    description: 'Energy spells and the spell power behind them',
    objective: 'dps' as const,
    emphasis: { dmg_energy: 1, spellDmgPct: 1, critChance: 0.4 },
  },
  {
    key: 'sorcerer_death',
    vocation: 'sorcerer' as const,
    name: 'Death damage',
    description: 'Death spells and the spell power behind them',
    objective: 'dps' as const,
    emphasis: { dmg_death: 1, spellDmgPct: 1, critChance: 0.4 },
  },
  {
    key: 'sorcerer_spell_power',
    vocation: 'sorcerer' as const,
    name: 'Spell power',
    description: 'Element-agnostic — spell power and crit, whatever you cast',
    objective: 'dps' as const,
    emphasis: { spellDmgPct: 1, critChance: 0.5, critDmg: 0.3 },
  },
  {
    key: 'sorcerer_mana_sustain',
    vocation: 'sorcerer' as const,
    name: 'Mana sustain',
    description: 'Casting without stopping — mana pool, leech and regeneration',
    objective: 'sustain' as const,
    emphasis: { manaLeech: 1, manaPct: 0.8, mpRegenPct: 0.8, lifeLeech: 0.4 },
  },

  // ── Druid ───────────────────────────────────────────────────────────────────────────────────
  {
    key: 'druid_earth',
    vocation: 'druid' as const,
    name: 'Earth damage',
    description: 'Earth spells and the spell power behind them',
    objective: 'dps' as const,
    emphasis: { dmg_earth: 1, spellDmgPct: 1, critChance: 0.4 },
  },
  {
    key: 'druid_ice',
    vocation: 'druid' as const,
    name: 'Ice damage',
    description: 'Ice spells and the spell power behind them',
    objective: 'dps' as const,
    emphasis: { dmg_ice: 1, spellDmgPct: 1, critChance: 0.4 },
  },
  {
    key: 'druid_spell_power',
    vocation: 'druid' as const,
    name: 'Spell power',
    description: 'Element-agnostic — spell power and crit, whatever you cast',
    objective: 'dps' as const,
    emphasis: { spellDmgPct: 1, critChance: 0.5, critDmg: 0.3 },
  },
  {
    key: 'druid_healing',
    vocation: 'druid' as const,
    name: 'Healing',
    description: 'Keeping the party up — heal power, regeneration and the mana for it',
    objective: 'sustain' as const,
    emphasis: { spellHealPct: 1, hpRegenPct: 0.6, lifeLeech: 0.6, manaPct: 0.4 },
  },
  {
    key: 'druid_farming',
    vocation: 'druid' as const,
    name: 'Farming',
    description: 'Gold and loot yield. Rank for experience with the Experience filter',
    objective: 'gold_per_hour' as const,
    emphasis: { lootPct: 1 },
  },

  // ── Monk ────────────────────────────────────────────────────────────────────────────────────
  {
    key: 'monk_physical',
    vocation: 'monk' as const,
    name: 'Physical damage',
    description: 'Fist output — attack, damage and the speed to land it',
    objective: 'dps' as const,
    emphasis: { dmg_physical: 1, atkPct: 1, attackSpeedPct: 0.6, critChance: 0.4 },
  },
  {
    key: 'monk_holy',
    vocation: 'monk' as const,
    name: 'Holy damage',
    description: 'Holy strikes rather than raw physical',
    objective: 'dps' as const,
    emphasis: { dmg_holy: 1, atkPct: 0.6, critChance: 0.4 },
  },
  {
    key: 'monk_crit',
    vocation: 'monk' as const,
    name: 'Crit',
    description: 'Critical rate and multiplier ahead of flat damage',
    objective: 'dps' as const,
    emphasis: { critChance: 1, critDmg: 1, atkPct: 0.5 },
  },
  {
    key: 'monk_tank',
    vocation: 'monk' as const,
    name: 'Tank',
    description: 'Standing in melee — health, armour and absorption',
    objective: 'ehp' as const,
    emphasis: {
      hpPct: 1,
      armorFlat: 1,
      defFlat: 0.6,
      absorb_all: 1,
      absorb_holy: 0.5,
      absorb_death: 0.5,
    },
  },
  {
    key: 'monk_avoidance',
    vocation: 'monk' as const,
    name: 'Avoidance',
    description: 'Not being hit at all. Dodge is on the blue scale and scores separately',
    objective: 'ehp' as const,
    emphasis: { special_dodge: 1, hpPct: 0.5, armorFlat: 0.4 },
  },
] as const;

export async function seedFilterPresets({ db }: SeederContext): Promise<void> {
  await db
    .insert(filterPreset)
    .values(PRESETS.map((preset) => ({ ...preset, emphasis: { ...preset.emphasis } })))
    .onConflictDoUpdate({
      target: [filterPreset.key, filterPreset.vocation],
      set: {
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        objective: sql`excluded.objective`,
        emphasis: sql`excluded.emphasis`,
        updatedAt: sql`now()`,
      },
    });
}
