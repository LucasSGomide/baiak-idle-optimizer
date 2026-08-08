import {
  firstRow,
  type IntegrationTestDatabase,
} from '../../config/database/integration-test.setup';
import { combatEvent, wave } from '../../config/database/schemas/capture.schema';
import type {
  COMBAT_EVENT_KIND_VALUES,
  COMBAT_SOURCE_KIND_VALUES,
  ELEMENT_VALUES,
} from '../../config/database/schemas/enums.schema';

type KindColumn = (typeof COMBAT_EVENT_KIND_VALUES)[number];
type ElementColumn = (typeof ELEMENT_VALUES)[number];
type SourceKindColumn = (typeof COMBAT_SOURCE_KIND_VALUES)[number];

/**
 * Writes `wave` and `combat_event` rows directly. The windowing read is what is under test, not the
 * loader that normally fills these tables — that has its own coverage on the capture repository.
 */

export async function seedWaveFactory(
  db: IntegrationTestDatabase,
  options: { captureId: number; cycle?: number; waveNo?: number; startedAt: Date; endedAt?: Date },
) {
  const row = firstRow(
    await db
      .insert(wave)
      .values({
        captureId: options.captureId,
        cycle: options.cycle ?? 1,
        waveNo: options.waveNo ?? 1,
        startedAt: options.startedAt,
        endedAt: options.endedAt ?? null,
      })
      .returning({ id: wave.id }),
  );

  return { seedWaveId: row.id };
}

export interface SeedCombatEventOptionsType {
  waveId: number;
  characterId?: number | null;
  kind?: KindColumn;
  element?: ElementColumn | null;
  /** Null on purpose is the point of several tests — absent is not zero. */
  amount?: number | null;
  /** What the crit multiplier read splits on. */
  crit?: boolean;
  /** The display name, which the by-foe crit read groups on. */
  foeName?: string | null;
  /**
   * What produced the hit. Omitted seeds `null` — an unattributed hit, which is what every capture
   * recorded before `fx.projectile` was kept holds, and what melee holds regardless.
   */
  sourceKind?: SourceKindColumn | null;
  at: Date;
}

export async function seedCombatEventFactory(
  db: IntegrationTestDatabase,
  options: SeedCombatEventOptionsType,
): Promise<void> {
  await db.insert(combatEvent).values({
    waveId: options.waveId,
    characterId: options.characterId ?? null,
    kind: options.kind ?? 'dealt',
    element: options.element === undefined ? 'holy' : options.element,
    amount: options.amount === undefined ? 100 : options.amount,
    crit: options.crit ?? false,
    foeName: options.foeName ?? null,
    sourceKind: options.sourceKind ?? null,
    at: options.at,
  });
}
