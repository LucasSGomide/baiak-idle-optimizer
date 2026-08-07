import { pgEnum } from 'drizzle-orm/pg-core';

/**
 * The enums crossing the API boundary. Each is declared **once** here and reused by every table
 * and every DTO — the Postgres type name is the shared `enumName` gotcha #2 requires, so the
 * generated Orval client gets one type per enum instead of one per usage site.
 */

export const VOCATION_VALUES = ['knight', 'paladin', 'sorcerer', 'druid', 'monk'] as const;

export const ELEMENT_VALUES = [
  'physical',
  'energy',
  'earth',
  'fire',
  'ice',
  'holy',
  'death',
] as const;

/**
 * What a spell's words resolve to. A superset of `ELEMENT_VALUES`, composed from it rather than
 * re-listed, plus `healing` — the client's own derivation returns it for `exura*` and it is not a
 * damage element, so it cannot join `ELEMENT_VALUES` without inventing a healing resistance on
 * every monster and a healing absorb on every item.
 */
export const SPELL_ELEMENT_VALUES = [...ELEMENT_VALUES, 'healing'] as const;

export const EQUIP_SLOT_VALUES = [
  'weapon',
  'ammo',
  'shield',
  'helmet',
  'armor',
  'legs',
  'boots',
  'amulet',
  'ring',
  'trinket',
] as const;

export const COMBAT_EVENT_KIND_VALUES = [
  'dealt',
  'taken',
  'healOther',
  'healSelf',
  'potion',
] as const;

// docs/knowledge-base/wiki/01-tiers-raridade.md — tier 0..5, and the number of rolled attributes equals the tier.
export const TIER_VALUES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'] as const;

export const IMBUEMENT_TIER_VALUES = ['basic', 'intricate', 'powerful'] as const;

/**
 * `fx.cd.group`. Only `attack` and `heal` appear in the reference captures; `support` is included
 * because the game's own spell list has it. A group outside this set is stored as null rather than
 * failing the load — the column is nullable for exactly that reason.
 */
export const SPELL_GROUP_VALUES = ['attack', 'heal', 'support'] as const;

/** `fx.xp` and `fx.gold` — the two yields a wave produces. */
export const YIELD_KIND_VALUES = ['xp', 'gold'] as const;

/**
 * Which signal resolved a capture member to a character. Recorded so "resolved by 2000 clean votes"
 * is distinguishable from "resolved by one stray levelup" when a downstream number looks wrong.
 */
export const MEMBER_RESOLUTION_VALUES = ['cast_vote', 'heal_target', 'levelup'] as const;

/**
 * Which slice of a capture a `capture_stat` row covers. `all` is a stored segment, not a derived
 * one — three rows per grain keeps every read a single `WHERE segment = ?` instead of a conditional
 * aggregate, and an immutable capture's numbers are materialized by rule.
 */
export const CAPTURE_SEGMENT_VALUES = ['boss', 'trash', 'all'] as const;

/**
 * What a capture recorded. A `hunt` announces waves; a `boss_run` is a standalone boss fought
 * outside them, which announces none — the case whose combat the loader used to drop entirely
 * (roadmap 50). Doc 12's wider taxonomy stops at the two kinds that exist.
 */
export const CAPTURE_KIND_VALUES = ['hunt', 'boss_run'] as const;

/**
 * Why a capture's character state is not uniform across its window. `imbuement_expiry` is a
 * `build_change` the loader can attribute precisely; `build_change` is the catch-all for a
 * `build_hash` that moved for any other reason (a respec, new gear).
 */
export const HETEROGENEITY_REASON_VALUES = ['levelup', 'imbuement_expiry', 'build_change'] as const;

/**
 * What produced a hit. `combatlog` never says, so this is only ever known through
 * `fx.projectile.missileId` — which means it is known for things that fly and unknown for melee.
 *
 * `weapon_element` is the fourth damage source of explorations/07: a proc that rides the swing
 * rather than being one. It has no measured missile id yet and must not be misfiled as `basic` —
 * the druid's rod procs per swing, the knight's axe procs per hit, and only the first marks a
 * basic attack.
 */
export const COMBAT_SOURCE_KIND_VALUES = ['basic', 'spell', 'weapon_element'] as const;

/**
 * How well a `missile_ability` row is known. `measured` means a capture paired the id to the
 * ability by equal counts and a few milliseconds of offset; `unconfirmed` means it was written down
 * from something weaker and must not silently label damage.
 *
 * The distinction exists because the map is **five ids from one ~3-minute capture**. A wrong row
 * mislabels damage, which is worse than the null it replaces.
 */
export const MISSILE_CONFIDENCE_VALUES = ['measured', 'unconfirmed'] as const;

/**
 * How rare a standalone boss is, as `data/bosses.json` states it — 78 archfoe, 14 nemesis, 4 bane.
 * Nothing derives it: the source names the rarity outright on 90 of the 96.
 */
export const BOSS_RARITY_VALUES = ['bane', 'archfoe', 'nemesis'] as const;

/**
 * What a `PlannerObjective` optimises for. Declared here rather than only in the domain because
 * `stat_calibration` is keyed on it — a weight measured for `dps` says nothing about `ehp`.
 */
export const PLANNER_OBJECTIVE_VALUES = [
  'dps',
  'sustain',
  'ehp',
  'xp_per_hour',
  'gold_per_hour',
] as const;

/**
 * What a calibrated stat weight was measured on. Damage rate resolved only one of the four stats
 * measured in roadmap 32; the rest needed a more direct observable, and which one is part of the
 * result. See `domain/value-object/calibration-observable.enum.ts`.
 */
export const CALIBRATION_OBSERVABLE_VALUES = [
  'damage_rate',
  'damage_per_hit',
  'crit_rate',
  'attack_interval',
  'party_damage_rate',
] as const;

export const vocationEnum = pgEnum('Vocation', VOCATION_VALUES);
export const elementEnum = pgEnum('Element', ELEMENT_VALUES);
export const spellElementEnum = pgEnum('SpellElement', SPELL_ELEMENT_VALUES);
export const equipSlotEnum = pgEnum('EquipSlot', EQUIP_SLOT_VALUES);
export const combatEventKindEnum = pgEnum('CombatEventKind', COMBAT_EVENT_KIND_VALUES);
export const tierEnum = pgEnum('Tier', TIER_VALUES);
export const imbuementTierEnum = pgEnum('ImbuementTier', IMBUEMENT_TIER_VALUES);
export const spellGroupEnum = pgEnum('SpellGroup', SPELL_GROUP_VALUES);
export const yieldKindEnum = pgEnum('YieldKind', YIELD_KIND_VALUES);
export const memberResolutionEnum = pgEnum('MemberResolution', MEMBER_RESOLUTION_VALUES);
export const captureSegmentEnum = pgEnum('CaptureSegment', CAPTURE_SEGMENT_VALUES);
export const captureKindEnum = pgEnum('CaptureKind', CAPTURE_KIND_VALUES);
export const heterogeneityReasonEnum = pgEnum('HeterogeneityReason', HETEROGENEITY_REASON_VALUES);
export const combatSourceKindEnum = pgEnum('CombatSourceKind', COMBAT_SOURCE_KIND_VALUES);
export const missileConfidenceEnum = pgEnum('MissileConfidence', MISSILE_CONFIDENCE_VALUES);
export const bossRarityEnum = pgEnum('BossRarity', BOSS_RARITY_VALUES);
export const plannerObjectiveEnum = pgEnum('PlannerObjective', PLANNER_OBJECTIVE_VALUES);
export const calibrationObservableEnum = pgEnum(
  'CalibrationObservable',
  CALIBRATION_OBSERVABLE_VALUES,
);
