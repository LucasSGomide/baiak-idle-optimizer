import { SetMetadata } from '@nestjs/common';

export const SKIP_TRANSACTION = 'skipTransaction';

/**
 * Keeps `TransactionInterceptor` off a route that touches no database.
 *
 * The interceptor is global on purpose — a route that had to opt *in* would eventually forget and
 * silently autocommit per statement. Opting out is therefore a decision that has to be written
 * down at the route, and the only thing that earns it is a handler with no query in it at all.
 *
 * The frame-append route is that: it writes bytes to a file every couple of seconds for the whole
 * length of a hunt, and a Postgres transaction opened and committed around each of those buys
 * nothing.
 */
export const SkipTransaction = () => SetMetadata(SKIP_TRANSACTION, true);
