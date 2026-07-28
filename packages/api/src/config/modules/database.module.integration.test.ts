import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';

import { firstRow, IntegrationTestSetup } from '../database/integration-test.setup';
import type { AppDatabase } from './database.module';
import { DATABASE, DatabaseModule, withTransaction } from './database.module';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ DATABASE_URL: harness.connectionUri })],
      }),
      DatabaseModule,
    ],
  }).compile();

  const sut = module.get<AppDatabase>(DATABASE);

  return { sut, module, harness };
}

describe('DatabaseModule', () => {
  it('should build a working connection from the config module DATABASE_URL', async () => {
    const { sut, module } = await makeSut();

    const result = await sut.execute<{ value: number }>(sql`SELECT 1 AS value`);

    expect(firstRow(result.rows).value).toBe(1);

    await module.close();
  });
});

/**
 * The CLI path. No request means no interceptor, so `entry-point/cli/*.cli.ts` calls this helper
 * itself — these are the guarantees it gets for doing so.
 */
describe('withTransaction', () => {
  async function countProbes(db: AppDatabase): Promise<number> {
    const result = await db.execute<{ count: string }>(
      sql`SELECT count(*)::text AS count FROM "character" WHERE game_id LIKE 'with-transaction-probe-%'`,
    );

    return Number(firstRow(result.rows).count);
  }

  // `character.game_id` is unique, so each probe row needs its own.
  async function insertProbe(
    handle: { execute: AppDatabase['execute'] },
    suffix: string,
  ): Promise<unknown> {
    return await handle.execute(
      sql`INSERT INTO "character" (game_id, name, vocation)
          VALUES (${`with-transaction-probe-${suffix}`}, 'Probe', 'paladin')`,
    );
  }

  let openModules: Awaited<ReturnType<typeof makeSut>>['module'][] = [];

  /** Each `makeSut` builds its own pool; leaving one open outlives the container. */
  async function sutDatabase() {
    const { sut, module } = await makeSut();
    openModules.push(module);

    return sut;
  }

  beforeEach(async () => {
    const setup = await IntegrationTestSetup.getInstance();
    await setup.truncateAll();
    openModules = [];
  });

  afterEach(async () => {
    await Promise.all(openModules.map(async (module) => await module.close()));
  });

  it('should commit the whole run when the work settles', async () => {
    const sut = await sutDatabase();

    await withTransaction(sut, async (tx) => {
      await insertProbe(tx, 'one');
      await insertProbe(tx, 'two');
    });

    await expect(countProbes(sut)).resolves.toBe(2);
  });

  it('should roll the whole run back when the work throws partway', async () => {
    const sut = await sutDatabase();

    await expect(
      withTransaction(sut, async (tx) => {
        await insertProbe(tx, 'one');

        throw new Error('CLI failed partway');
      }),
    ).rejects.toThrow('CLI failed partway');

    // The row written before the throw is gone — the reason the CLI wraps its work at all.
    await expect(countProbes(sut)).resolves.toBe(0);
  });

  it('should join an ambient transaction rather than nesting a second one', async () => {
    const sut = await sutDatabase();

    await expect(
      withTransaction(sut, async (outer) => {
        await insertProbe(outer, 'outer');

        // A repository calling `withTransaction` inside a wrapped CLI run lands here.
        await withTransaction(sut, async (inner) => {
          expect(inner).toBe(outer);
          await insertProbe(inner, 'inner');
        });

        throw new Error('outer failed after the inner work');
      }),
    ).rejects.toThrow('outer failed after the inner work');

    // Both rows go, including the one the inner call wrote — one transaction, not two.
    await expect(countProbes(sut)).resolves.toBe(0);
  });
});
