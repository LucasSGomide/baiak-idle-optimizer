import { sql } from 'drizzle-orm';

import { missileAbility } from '../schemas/missile-ability.schema';
import type { SeederContext } from './static-data.seeder';

/**
 * The measured `missileId → ability` map from the `Prison` diagnostic (2026-08-06).
 *
 * Like `stat-calibration.seeder.ts` and unlike everything under `reference/`, this is **our own
 * measurement rather than game reference data** — nothing parses it out of `data/*.json`, because
 * the client does not publish it. It is seeded rather than migrated for the same reason: a number
 * that came from an experiment should be diffable in a pull request next to the run that produced
 * it. It ignores `snapshotId` for the same reason too — a game deploy does not invalidate a
 * measurement, and if a patch renumbers the missiles, the pairing gets re-run and these constants
 * get edited, deliberately and visibly.
 *
 * **The full method and every count is in `docs/explorations/08-combat-action-model.md`.** Do not
 * add a row here without a capture behind it: an id nobody cast that session is unknown, and a
 * wrong row silently mislabels damage, which is worse than the null it replaces. Ids 15 (n=9) and
 * 9 (n=7) matched neither cast nor swing and are absent on purpose.
 */

const PRISON = 'Prison capture 2026-08-06, ordered match across the whole recording';

const MISSILE_ABILITIES = [
  {
    /**
     * The one that is not a spell. 81 projectiles matched no cast at all and sat on the paladin's
     * own `fx.atk` ticks — 79 of 81 within 200 ms, median delta 0 ms. This is the term
     * `attackSpeedPct` and `critChance` are documented to scale, isolated for the first time.
     */
    missileId: 37,
    sourceKind: 'basic' as const,
    ability: null,
    vocation: 'paladin' as const,
    confidence: 'measured' as const,
    evidence: `${PRISON}: n=81, 79/81 within 200 ms of member 1's attack ticks, median delta 0 ms`,
  },
  {
    missileId: 38,
    sourceKind: 'spell' as const,
    ability: 'exori dir san',
    vocation: 'paladin' as const,
    confidence: 'measured' as const,
    evidence: `${PRISON}: n=32, median offset −3 ms, spread 22 ms`,
  },
  {
    missileId: 29,
    sourceKind: 'spell' as const,
    ability: 'adori mas frigo',
    vocation: 'druid' as const,
    confidence: 'measured' as const,
    evidence: `${PRISON}: n=41, median offset −3 ms, spread 31 ms`,
  },
  {
    /**
     * **Physical, exactly like the basic attack** — so element cannot separate the two and the
     * missile id can. That mixture is what made the paladin's non-crit physical distribution
     * bimodal, and it is the single strongest reason this table exists.
     */
    missileId: 28,
    sourceKind: 'spell' as const,
    ability: 'exori dir moe',
    vocation: 'paladin' as const,
    confidence: 'measured' as const,
    evidence: `${PRISON}: n=22, median offset −3 ms, spread 31 ms, physical like the basic attack`,
  },
  {
    missileId: 35,
    sourceKind: 'spell' as const,
    ability: 'exevo tempo mas san',
    vocation: 'paladin' as const,
    confidence: 'measured' as const,
    evidence: `${PRISON}: n=15, median offset −2 ms, spread 28 ms`,
  },
] as const;

export async function seedMissileAbilities({ db }: SeederContext): Promise<void> {
  await db
    .insert(missileAbility)
    .values([...MISSILE_ABILITIES])
    .onConflictDoUpdate({
      target: [missileAbility.missileId],
      set: {
        sourceKind: sql`excluded.source_kind`,
        ability: sql`excluded.ability`,
        vocation: sql`excluded.vocation`,
        confidence: sql`excluded.confidence`,
        evidence: sql`excluded.evidence`,
        updatedAt: sql`now()`,
      },
    });
}
