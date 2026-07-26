// Barrel files are banned (docs/naming.md). This module is not a barrel: it composes the single
// Drizzle schema object the connection and the test harness are built from. Every table slice adds
// exactly one import line here.

import * as enums from './schemas/enums.schema';
import * as gameSnapshot from './schemas/game-snapshot.schema';

export const databaseSchema = {
  ...enums,
  ...gameSnapshot,
};
