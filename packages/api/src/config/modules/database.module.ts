import { AsyncLocalStorage } from 'node:async_hooks';

import type { OnApplicationShutdown } from '@nestjs/common';
import { Global, Inject, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { databaseSchema } from '../database/database.schema';
import type { EnvironmentConfig } from '../environment.config';

export const DATABASE = Symbol('Database');
export const DATABASE_POOL = Symbol('DatabasePool');

export type AppDatabase = NodePgDatabase<typeof databaseSchema>;

/** The handle Drizzle hands a `transaction()` callback. Every repository private method takes one. */
export type TransactionType = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

/**
 * The transaction in flight for the current request, if any.
 *
 * A transaction is **per request**, not per repository call: the HTTP interceptor opens one and
 * every repository and DAO underneath it resolves its handle from here, so no use case, repository
 * signature or test ever mentions a transaction.
 */
const TRANSACTION_STORE = new AsyncLocalStorage<TransactionType>();

/**
 * Runs `work` inside a transaction that everything underneath it joins.
 *
 * Entry-points without a request open their own: `entry-point/cli/*.cli.ts` calls this directly.
 * That is the known cost of the choice — the CLI is on its own, and forgetting the wrapper means
 * autocommit per statement.
 */
export async function withTransaction<T>(
  db: AppDatabase,
  work: (tx: TransactionType) => Promise<T>,
): Promise<T> {
  const ambient = TRANSACTION_STORE.getStore();

  // Already inside one — join it rather than opening a nested transaction, so a rollback undoes
  // the whole request rather than one repository call inside it.
  if (ambient !== undefined) {
    return await work(ambient);
  }

  return await db.transaction(
    async (tx) => await TRANSACTION_STORE.run(tx, async () => await work(tx)),
  );
}

/**
 * The handle a read should use: the request's transaction when there is one — so a read sees the
 * writes made earlier in the same request — and the pool otherwise.
 */
export function resolveHandle(db: AppDatabase): AppDatabase | TransactionType {
  return TRANSACTION_STORE.getStore() ?? db;
}

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentConfig, true>): Pool =>
        new Pool({
          connectionString: config.get('DATABASE_URL', { infer: true }),
          // Never reap idle clients. pg's default closes one after 10s idle, and a checkout that
          // races that removal is handed a client already ending — "Client was closed and is not
          // queryable", from a query that did nothing wrong. It only shows up after a quiet spell,
          // which is exactly the shape of the recording deadline: a window that expires ten
          // minutes after the last request finalises on a pool nothing has touched since.
          idleTimeoutMillis: 0,
        }),
    },
    {
      provide: DATABASE,
      inject: [DATABASE_POOL],
      useFactory: (pool: Pool): AppDatabase => drizzle(pool, { schema: databaseSchema }),
    },
  ],
  exports: [DATABASE, DATABASE_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
    this.logger.log('Database pool closed');
  }
}
