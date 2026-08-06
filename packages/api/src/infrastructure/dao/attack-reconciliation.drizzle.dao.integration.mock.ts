import {
  firstRow,
  type IntegrationTestDatabase,
} from '../../config/database/integration-test.setup';
import { attackTick } from '../../config/database/schemas/capture.schema';

/**
 * Writes `attack_tick` rows directly, the way `segment-damage.drizzle.dao.integration.mock.ts`
 * writes waves and combat events: the read is what is under test, not the capture loader that
 * normally fills the table.
 */
export async function seedAttackTickFactory(
  db: IntegrationTestDatabase,
  options: { waveId: number; characterId?: number | null; intervalMs?: number; at: Date },
) {
  const row = firstRow(
    await db
      .insert(attackTick)
      .values({
        waveId: options.waveId,
        characterId: options.characterId ?? null,
        // The paladin's measured cadence at `p_rapid` 1, so a default tick's window is a second
        // wide enough to hold a hit without the test having to say so.
        intervalMs: options.intervalMs ?? 1000,
        at: options.at,
      })
      .returning({ id: attackTick.id }),
  );

  return { seedAttackTickId: row.id };
}
