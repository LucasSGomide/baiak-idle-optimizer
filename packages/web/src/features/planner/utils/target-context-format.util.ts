import { formatDecimal } from '@/shared/lib/number.util';

import type { Kind, Objective, TargetSelection, Variant } from '../types/target-context.type';

/**
 * Display formatting only (non-negotiable 9). Nothing here derives a figure — every function takes
 * a number the API sent and decides how it looks, and `null` renders as an em dash so "unknown"
 * can never be read as zero.
 *
 * Every unbounded figure goes through `formatDecimal`, which caps fraction digits at two.
 */

export const UNKNOWN = '—';

export function formatCount(value: number | null): string {
  return value === null ? UNKNOWN : formatDecimal(value);
}

export function formatMilliseconds(value: number | null): string {
  return value === null ? UNKNOWN : `${formatDecimal(value / 1000)}s`;
}

export function formatPerHour(value: number | null): string {
  return value === null ? UNKNOWN : `${Math.round(value).toLocaleString('en-US')}/h`;
}

/** A share the API sent as 0–1. */
export function formatShare(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/** Positive resists, negative is a vulnerability — the sign is carried, never dropped. */
export function formatResistance(value: number): string {
  return `${value > 0 ? '+' : ''}${String(value)}%`;
}

const OBJECTIVE_LABEL: Record<Objective, string> = {
  dps: 'Damage per second',
  sustain: 'Sustain',
  ehp: 'Effective HP',
  xp_per_hour: 'XP per hour',
  gold_per_hour: 'Gold per hour',
};

export function objectiveLabel(objective: Objective): string {
  return OBJECTIVE_LABEL[objective] ?? objective;
}

const VARIANT_LABEL: Record<Variant, string> = {
  monster: 'Regular monster',
  boss: 'Boss',
  stage_boss: 'Stage boss',
};

export function variantLabel(variant: Variant): string {
  return VARIANT_LABEL[variant] ?? variant;
}

const KIND_LABEL: Record<Kind, string> = {
  none: 'No target',
  hunt: 'Hunt trash',
  stage_boss: 'Stage boss',
  boss_run: 'Boss run',
  pvp: 'PVP',
};

export function kindLabel(kind: Kind): string {
  return KIND_LABEL[kind] ?? kind;
}

/**
 * What each term on the summary means, in one place because the same words appear as a label and
 * as its tooltip. Copy, not calculation — every number they describe is still the API's.
 */
export const GLOSSARY = {
  effectiveHp:
    'The creature’s HP after the server’s variant multiplier — a regular monster is at 200%. ' +
    'It is not yet adjusted for how well your elements land; the resistances below are what a ' +
    'planner applies on top.',
  monsterCount:
    'The hunt’s maxAlive: how many are up at the same time. A single creature is always 1.',
  spawnCadence:
    'The hunt’s spawnMs: how long the game waits before replacing a kill. A single creature has ' +
    'no cadence at all.',
  killCeiling:
    'One hour divided by the spawn cadence — the most kills an hour this hunt can supply, ' +
    'however fast the party kills. Beat it and you are spawn-capped, not damage-capped.',
  expectedFight:
    'How long one kill should take at a sustained clear rate: alive-at-once × spawn cadence. An ' +
    'upper bound, not a prediction — a party that out-damages the spawn rate hits the kill ' +
    'ceiling instead.',
  stageBoss:
    'The monster the hunt declares as its wave headliner. 18 of 60 hunts declare none, and an ' +
    'undeclared boss is left absent rather than guessed at.',
  resistances:
    'Percentages, per element. Positive reduces the damage you deal, negative means you deal ' +
    'extra — the damage multiplier is 1 − resist/100. Never clamped to zero.',
  incomingDamage:
    'How the damage this target deals splits across the elements, as shares of its total. What ' +
    'a Protect-<element> decision is made from.',
  unverified:
    'Boss stat derivation is unresolved, so these fields carry the multiplier applied to a number ' +
    'nothing has measured. Do not read them as ground truth.',
} as const;

const KIND_HINT: Record<Kind, string> = {
  none: 'Nothing picked, so element weights are flat and no resistance scaling applies.',
  hunt: 'Ordinary hunt trash — the only kind whose numbers nothing puts in question.',
  stage_boss: 'The wave headliner. Its stats are scaled but unverified.',
  boss_run: 'A boss fought on its own. Its stats are scaled but unverified.',
  pvp: 'Another player. No data source exists for this yet.',
};

export function kindHint(kind: Kind): string {
  return KIND_HINT[kind] ?? '';
}

/** `hunt:1` / `monster:5` — the option value a `<select>` can round-trip. */
export function encodeTarget(target: TargetSelection): string {
  return target.kind === 'hunt'
    ? `hunt:${String(target.huntId)}`
    : `monster:${String(target.monsterId)}`;
}

export function decodeTarget(value: string): TargetSelection | undefined {
  const [kind, id] = value.split(':');
  const parsed = Number(id);

  if (!Number.isFinite(parsed)) return undefined;
  if (kind === 'hunt') return { kind: 'hunt', huntId: parsed };
  if (kind === 'monster') return { kind: 'monster', monsterId: parsed };

  return undefined;
}
