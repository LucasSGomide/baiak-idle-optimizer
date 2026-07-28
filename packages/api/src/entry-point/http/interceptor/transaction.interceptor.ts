import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import { defaultIfEmpty, from, lastValueFrom, type Observable } from 'rxjs';

import type { AppDatabase } from '../../../config/modules/database.module';
import { DATABASE, withTransaction } from '../../../config/modules/database.module';

/**
 * One transaction per request: opened before the handler runs, committed when it settles, rolled
 * back when it throws.
 *
 * Repositories and DAOs resolve their handle from the same `AsyncLocalStorage` this populates, so
 * nothing below has to be told a transaction exists. Reads get the same treatment as writes — a
 * read-only transaction is cheap, and a per-route opt-in is a thing nobody would maintain.
 *
 * This does **not** license two-aggregate writes. Aggregates are still the consistency boundary in
 * the domain sense; this makes one command's write durable as a unit.
 */
@Injectable()
export class TransactionInterceptor implements NestInterceptor {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return from(
      withTransaction(this.db, async () => {
        // A handler returning nothing completes without emitting; `lastValueFrom` would reject on
        // that, which would roll back a request that actually succeeded.
        return await lastValueFrom(next.handle().pipe(defaultIfEmpty(undefined)));
      }),
    );
  }
}
