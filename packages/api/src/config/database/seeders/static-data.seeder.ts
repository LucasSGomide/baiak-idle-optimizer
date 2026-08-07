import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { databaseSchema } from '../database.schema';
import type { ReferenceSources } from './reference-source.type';
import { seedBosses } from './reference/bosses.seeder';
import { seedHunts } from './reference/hunts.seeder';
import { seedImbuements } from './reference/imbuements.seeder';
import { seedItems } from './reference/items.seeder';
import { seedMonsters } from './reference/monsters.seeder';
import { seedServerConfig } from './reference/server-config.seeder';
import { seedSpells } from './reference/spells.seeder';
import { seedTalentNodes } from './reference/talent-nodes.seeder';
import { seedFilterPresets } from './filter-preset.seeder';
import { seedMissileAbilities } from './missile-ability.seeder';
import { seedStatCalibrations } from './stat-calibration.seeder';

/**
 * A seeder runs on whatever handle its caller opened: the pool, or the transaction the reference
 * CLI wraps the whole seed in. Both satisfy the query builder the seeders use.
 */
export type SeederDatabase =
  | NodePgDatabase<typeof databaseSchema>
  | Parameters<Parameters<NodePgDatabase<typeof databaseSchema>['transaction']>[0]>[0];

/**
 * What every seeder is handed: the connection, the **parsed** sources (never a file path) and the
 * `game_snapshot` this run resolved. The snapshot id is written as `first_seen_snapshot_id` on
 * insert and `last_seen_snapshot_id` on both insert and update, so a row that stopped appearing in
 * the game is detectable without versioning the table.
 */
export interface SeederContext {
  readonly db: SeederDatabase;
  readonly sources: ReferenceSources;
  readonly snapshotId: number;
}

export type Seeder = (context: SeederContext) => Promise<void>;

// Barrels are banned — each seeder is imported explicitly and appended to this list. Order matters:
// hunts and bosses FK against monsters.
const seeders: Seeder[] = [
  seedServerConfig,
  seedMonsters,
  seedHunts,
  seedBosses,
  seedItems,
  seedImbuements,
  seedTalentNodes,
  seedSpells,
  // Not game reference data — our own A/B measurements. It ignores `sources` and `snapshotId`, and
  // rides here so one command loads everything a planner needs to rank.
  seedStatCalibrations,
  // Ours as well, and for the same reason: the missile → ability pairings are measured from a
  // capture rather than published by the game, so they are diffable next to the run behind them.
  seedMissileAbilities,
  // Also ours rather than the game's: the named filters the talent planner ranks under. Seeded so
  // that adding one never touches `packages/web`.
  seedFilterPresets,
];

export async function runSeeders(context: SeederContext): Promise<void> {
  for (const seed of seeders) {
    await seed(context);
  }
}

/**
 * Postgres caps a statement at 65,535 bound parameters, and the catalog is wide enough to hit it —
 * reference inserts go in batches. A completed run is the goal, not a single statement.
 */
export function chunked<T>(rows: readonly T[], size = 500): T[][] {
  const batches: T[][] = [];

  for (let index = 0; index < rows.length; index += size) {
    batches.push(rows.slice(index, index + size));
  }

  return batches;
}

/** The seeder names reported in the run summary, in the order they execute. */
export function seederNames(): string[] {
  return seeders.map((seed) => seed.name);
}
