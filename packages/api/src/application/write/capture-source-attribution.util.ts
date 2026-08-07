import type { MissileAbilityReadModel } from '../dao/missile-ability.dao';
import { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import type { FxCastType, FxHitType, FxProjectileType } from './capture-frame.mapper';

/**
 * How long a projectile may take to land. Measured: joining `projectile(toX,toY)` to `hit(x,y)`
 * within 400 ms recovered the amount for 191 of 207 projectiles (explorations/08).
 */
export const PROJECTILE_HIT_WINDOW_MS = 400;

/**
 * How far a cast frame and its projectile may sit apart before the pairing stops being one event on
 * two channels. The measured offsets are a median of −3 ms with a 22–31 ms spread, so this is
 * generous by design — it exists to reject a coincidence, not to re-measure the jitter.
 */
export const CAST_PAIRING_TOLERANCE_MS = 200;

/** What produced a hit, once the missile that caused it has been identified. */
export interface AttributedSourceType {
  sourceKind: CombatSourceKind;
  /** The `missile_ability` row this came from — provenance, so a wrong pairing is traceable. */
  abilityId: number;
}

export interface SourceAttributionInputType {
  projectiles: readonly FxProjectileType[];
  hits: readonly FxHitType[];
  casts: readonly FxCastType[];
  /** The measured `missileId → ability` map. Empty means nothing can be attributed, not an error. */
  map: readonly MissileAbilityReadModel[];
}

/**
 * Attributes hits to the ability that produced them, by way of the projectile that flew there.
 *
 * **The rule is equal counts plus ordered matching, and the naive alternative was tried and
 * failed.** Attributing each projectile to the nearest preceding cast returned `exura sio` for
 * 37–64% of every missile id, because the healer's casts blanket the timeline (explorations/08).
 * So the map is never taken on trust: a spell's id is only honoured when this capture's own casts
 * corroborate it, by count and then pairwise in time order. A group whose counts disagree stays
 * wholly unattributed rather than matching a prefix — a partial match is a guess wearing an
 * ordering.
 *
 * A basic attack is corroborated by nothing, because nothing casts a swing. Its id is honoured on
 * the map's word alone, which is exactly why the map records the evidence behind that row.
 *
 * **Attribution is partial by construction and must stay so.** Projectiles exist only for things
 * that fly: the paladin is solved, the knight is melee and is not, and a hit with no projectile —
 * or with a missile id the map has never seen — carries no source at all rather than a plausible
 * one.
 *
 * Pure: no repository, no clock, no config. Shared by the load and the re-load so a re-loaded
 * capture attributes identically.
 */
export function attributeSources(
  input: SourceAttributionInputType,
): Map<FxHitType, AttributedSourceType> {
  const byMissileId = new Map(input.map.map((row) => [row.missileId, row]));
  const attributed = new Map<FxHitType, AttributedSourceType>();
  const claimedHits = new Set<FxHitType>();

  for (const [missileId, group] of groupByMissileId(input.projectiles)) {
    const row = byMissileId.get(missileId);

    // A missile id nobody has measured. Most likely a monster's ranged attack — ids 15 and 9 in the
    // diagnostic matched neither a cast nor a swing — and certainly not something to guess at.
    if (row === undefined) continue;
    if (!corroborated(row, group, input.casts)) continue;

    for (const projectile of group) {
      const hit = findHit(projectile, input.hits, claimedHits);

      if (hit === undefined) continue;

      claimedHits.add(hit);
      attributed.set(hit, { sourceKind: row.sourceKind, abilityId: row.id });
    }
  }

  return attributed;
}

/** Projectiles per missile id, each list left in the order the file reported them. */
function groupByMissileId(
  projectiles: readonly FxProjectileType[],
): Map<number, FxProjectileType[]> {
  const grouped = new Map<number, FxProjectileType[]>();

  for (const projectile of projectiles) {
    grouped.set(projectile.missileId, [...(grouped.get(projectile.missileId) ?? []), projectile]);
  }

  return grouped;
}

/**
 * Whether this capture's own casts back the map's claim for one missile id.
 *
 * Two tests, and both must pass for the **whole group**: the counts are equal, and every pair lines
 * up in time order within the tolerance. Equal counts alone would pass on a coincidence; ordered
 * pairing alone would pass on a prefix.
 *
 * A source with no words — a basic attack, or a weapon-element proc — has nothing to corroborate
 * against and is taken from the map directly.
 */
function corroborated(
  row: MissileAbilityReadModel,
  projectiles: readonly FxProjectileType[],
  casts: readonly FxCastType[],
): boolean {
  if (row.sourceKind !== CombatSourceKind.SPELL) return true;
  if (row.ability === null) return false;

  const words = row.ability;
  const matching = casts
    .filter((cast) => cast.words === words)
    .sort((left, right) => left.at.getTime() - right.at.getTime());

  if (matching.length !== projectiles.length) return false;

  const ordered = [...projectiles].sort((left, right) => left.at.getTime() - right.at.getTime());

  return ordered.every((projectile, index) => {
    const cast = matching[index];

    return (
      cast !== undefined &&
      Math.abs(cast.at.getTime() - projectile.at.getTime()) <= CAST_PAIRING_TOLERANCE_MS
    );
  });
}

/**
 * The hit a projectile landed: same tile, closest in time, within the window, not already claimed.
 *
 * Nearest-in-time is safe here in a way it is not on the cast side, because the tile match has
 * already done the discriminating — two projectiles landing on the same tile inside 400 ms are the
 * same volley, and the amount is what is being recovered rather than the identity.
 */
function findHit(
  projectile: FxProjectileType,
  hits: readonly FxHitType[],
  claimed: ReadonlySet<FxHitType>,
): FxHitType | undefined {
  let best: FxHitType | undefined;
  let bestDelta = Number.POSITIVE_INFINITY;

  for (const hit of hits) {
    if (claimed.has(hit)) continue;
    if (hit.x !== projectile.toX || hit.y !== projectile.toY) continue;

    const delta = Math.abs(hit.at.getTime() - projectile.at.getTime());

    if (delta > PROJECTILE_HIT_WINDOW_MS || delta >= bestDelta) continue;

    best = hit;
    bestDelta = delta;
  }

  return best;
}
