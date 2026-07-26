import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { databaseSchema } from '../database.schema';

export type SeederDatabase = NodePgDatabase<typeof databaseSchema>;

export type Seeder = (db: SeederDatabase) => Promise<void>;

// Baseline reference rows land here in roadmap 02. The structure exists now so the harness contract
// (`seedStaticData()`) is complete from the first slice. Barrels are banned — each seeder is
// imported explicitly and appended to this list.
const seeders: Seeder[] = [];

export async function runSeeders(db: SeederDatabase): Promise<void> {
  for (const seed of seeders) {
    await seed(db);
  }
}
