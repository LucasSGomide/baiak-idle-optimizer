import type { DatabaseError } from 'pg';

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
  INVALID_TEXT_REPRESENTATION: '22P02',
} as const;
