import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { DatabaseError } from 'pg';
import { Pool } from 'pg';

import { databaseSchema } from './database.schema';
import { resolveGameSnapshot } from './seeders/game-snapshot.seeder';
import { loadReferenceSources } from './seeders/reference-source.util';
import { runSeeders } from './seeders/static-data.seeder';

/**
 * The one bootstrap file for the integration tier: the shared container, the helpers every
 * integration suite asserts through, and the Jest hooks that make both work.
 *
 * It is both imported by test files and registered as the integration project's
 * `setupFilesAfterEnv`, so its module body runs exactly once per test file either way.
 */

export type IntegrationTestDatabase = NodePgDatabase<typeof databaseSchema>;

export class IntegrationTestSetup {
  private static instance: Promise<IntegrationTestSetup> | undefined;

  private constructor(
    private readonly container: StartedPostgreSqlContainer,
    private readonly pool: Pool,
    readonly db: IntegrationTestDatabase,
  ) {}

  static getInstance(): Promise<IntegrationTestSetup> {
    IntegrationTestSetup.instance ??= IntegrationTestSetup.boot();
    return IntegrationTestSetup.instance;
  }

  /** Lets a test build the application's own connection against this container. */
  get connectionUri(): string {
    return this.container.getConnectionUri();
  }

  static get isBooted(): boolean {
    return IntegrationTestSetup.instance !== undefined;
  }

  private static async boot(): Promise<IntegrationTestSetup> {
    const container = await new PostgreSqlContainer('postgres:16-alpine').start();
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const db = drizzle(pool, { schema: databaseSchema });

    await migrate(db, { migrationsFolder: 'src/config/database/migrations' });

    return new IntegrationTestSetup(container, pool, db);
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
    IntegrationTestSetup.instance = undefined;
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

/**
 * Drizzle wraps driver failures in its own error whose message is the failed SQL — the constraint
 * name and SQLSTATE only survive on the `cause`. Integration tests assert on those, never on the
 * message text.
 */
export async function rejectedDatabaseError(promise: Promise<unknown>): Promise<DatabaseError> {
  try {
    await promise;
  } catch (error) {
    return ((error as { cause?: DatabaseError }).cause ?? error) as DatabaseError;
  }

  throw new Error('Expected the query to be rejected, but it succeeded');
}

/** SQLSTATE codes the schema suites assert on. */
export const PG_ERROR = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  NOT_NULL_VIOLATION: '23502',
  INVALID_TEXT_REPRESENTATION: '22P02',
} as const;

/**
 * Jest 30 **ignores `testTimeout` set inside a `projects[]` entry**, so the integration project ran
 * on the 5s default no matter what `jest.config.ts` declared. Every integration test talks to a real
 * Postgres in Docker, where 5s is borderline — the symptom was a different handful of suites failing
 * at random each run, with cascading "failed query" errors from the transactions the timed-out tests
 * left open.
 *
 * `jest.setTimeout` in `setupFilesAfterEnv` is the placement Jest honours, and this file is
 * registered there for the integration project alone.
 */
jest.setTimeout(60_000);

// The container is stopped once per worker, so no test file ever owns `shutdown()`.
afterAll(async () => {
  if (IntegrationTestSetup.isBooted) {
    await (await IntegrationTestSetup.getInstance()).shutdown();
  }
});
