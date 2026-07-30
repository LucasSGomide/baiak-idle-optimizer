import type { CallHandler, ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { EMPTY, lastValueFrom, of, throwError } from 'rxjs';

import type { AppDatabase } from '../../../config/modules/database.module';
import { TransactionInterceptor } from './transaction.interceptor';

/**
 * A transaction that records how it ended. Drizzle commits when the callback resolves and rolls
 * back when it rejects, so "did the callback throw" is exactly the commit/rollback decision.
 */
function makeSut(props?: { skipTransaction?: boolean }) {
  const outcome = { committed: false, rolledBack: false };

  const mockDatabase = {
    transaction: jest.fn(async (work: (tx: unknown) => Promise<unknown>) => {
      try {
        const result = await work({});
        outcome.committed = true;

        return result;
      } catch (error) {
        outcome.rolledBack = true;
        throw error;
      }
    }),
  } as unknown as AppDatabase;

  const mockContext = {
    getHandler: () => () => undefined,
    getClass: () => TransactionInterceptor,
  } as unknown as ExecutionContext;

  const mockReflector = {
    getAllAndOverride: jest.fn().mockReturnValue(props?.skipTransaction),
  } as unknown as Reflector;

  return {
    sut: new TransactionInterceptor(mockDatabase, mockReflector),
    mockContext,
    mockDatabase,
    outcome,
  };
}

describe('TransactionInterceptor', () => {
  describe('intercept', () => {
    it('should commit and pass the handler result through when the handler settles', async () => {
      const { sut, mockContext, outcome } = makeSut();
      const next: CallHandler = { handle: () => of('any-result') };

      await expect(lastValueFrom(sut.intercept(mockContext, next))).resolves.toBe('any-result');

      expect(outcome).toEqual({ committed: true, rolledBack: false });
    });

    it('should roll back and rethrow when the handler throws', async () => {
      const { sut, mockContext, outcome } = makeSut();
      const next: CallHandler = { handle: () => throwError(() => new Error('handler failed')) };

      await expect(lastValueFrom(sut.intercept(mockContext, next))).rejects.toThrow(
        'handler failed',
      );

      expect(outcome).toEqual({ committed: false, rolledBack: true });
    });

    it('should commit a handler that completes without emitting', async () => {
      const { sut, mockContext, outcome } = makeSut();
      const next: CallHandler = { handle: () => EMPTY };

      // A 204-style handler emits nothing; without the `defaultIfEmpty` guard this would reject
      // and roll back a request that actually succeeded.
      await expect(lastValueFrom(sut.intercept(mockContext, next))).resolves.toBeUndefined();

      expect(outcome).toEqual({ committed: true, rolledBack: false });
    });

    it('should open exactly one transaction per request', async () => {
      const { sut, mockContext, mockDatabase } = makeSut();
      const next: CallHandler = { handle: () => of('any-result') };

      await lastValueFrom(sut.intercept(mockContext, next));

      expect(mockDatabase.transaction).toHaveBeenCalledTimes(1);
    });

    it('should open no transaction for a route marked @SkipTransaction', async () => {
      const { sut, mockContext, mockDatabase } = makeSut({ skipTransaction: true });
      const next: CallHandler = { handle: () => of('any-result') };

      // The frame-append route writes bytes to a file and touches no database; paying for a
      // transaction every couple of seconds for a whole hunt buys nothing.
      await expect(lastValueFrom(sut.intercept(mockContext, next))).resolves.toBe('any-result');

      expect(mockDatabase.transaction).not.toHaveBeenCalled();
    });
  });
});
