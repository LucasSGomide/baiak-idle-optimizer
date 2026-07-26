import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { databaseSchema } from './database.schema';
import { resolveGameSnapshot } from './seeders/game-snapshot.seeder';
import { loadReferenceSources } from './seeders/reference-source.loader';
import { runSeeders } from './seeders/static-data.seeder';

export type IntegrationTestDatabase = NodePgDatabase<typeof databaseSchema>;

export class IntegrationTestHarness {
  private static instance: Promise<IntegrationTestHarness> | undefined;

  private constructor(
    private readonly container: StartedPostgreSqlContainer,
    private readonly pool: Pool,
    readonly db: IntegrationTestDatabase,
  ) {}

  static getInstance(): Promise<IntegrationTestHarness> {
    IntegrationTestHarness.instance ??= IntegrationTestHarness.boot();
    return IntegrationTestHarness.instance;
  }

  /** Lets a test build the application's own connection against this container. */
  get connectionUri(): string {
    return this.container.getConnectionUri();
  }

  static get isBooted(): boolean {
    return IntegrationTestHarness.instance !== undefined;
  }

  private static async boot(): Promise<IntegrationTestHarness> {
    const container = await new PostgreSqlContainer('postgres:16-alpine').start();
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const db = drizzle(pool, { schema: databaseSchema });

    await migrate(db, { migrationsFolder: 'src/config/database/migrations' });

    return new IntegrationTestHarness(container, pool, db);
  }

  /**
   * The real ingest, over the committed `data/*.json` — the same code path `db:seed:reference`
   * runs, so a seeder suite asserts on production behaviour rather than on a fixture.
   */
  async seedStaticData(): Promise<number> {
    const sources = loadReferenceSources();
    const { snapshotId } = await resolveGameSnapshot(this.db, sources);

    await runSeeders({ db: this.db, sources, snapshotId });

    return snapshotId;
  }

  async truncateAll(): Promise<void> {
    const { rows } = await this.pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename NOT LIKE '__drizzle%'`,
    );
    if (rows.length === 0) return;

    const tables = rows.map((row) => `"public"."${row.tablename}"`).join(', ');
    await this.db.execute(sql.raw(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`));
  }

  async shutdown(): Promise<void> {
    await this.pool.end();
    await this.container.stop();
    IntegrationTestHarness.instance = undefined;
  }
}

/**
 * Reads the row a query is expected to have returned. `noUncheckedIndexedAccess` types `rows[0]` as
 * possibly-undefined; asserting it here fails with a real message instead of a
 * `Cannot read properties of undefined` several lines further down the test.
 */
export function firstRow<T>(rows: readonly T[]): T {
  const [row] = rows;

  if (row === undefined) {
    throw new Error('Expected the query to return at least one row, but it returned none');
  }

  return row;
}
