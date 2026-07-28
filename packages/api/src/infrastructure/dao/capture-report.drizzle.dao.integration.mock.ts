import type { IntegrationTestDatabase } from '../../config/database/integration-test.harness';
import { captureStat } from '../../config/database/schemas/capture.schema';
import type {
  CAPTURE_SEGMENT_VALUES,
  ELEMENT_VALUES,
} from '../../config/database/schemas/enums.schema';

type SegmentColumn = (typeof CAPTURE_SEGMENT_VALUES)[number];
type ElementColumn = (typeof ELEMENT_VALUES)[number];

export interface SeedCaptureStatOptionsType {
  captureId: number;
  segment: SegmentColumn;
  characterId?: number | null;
  element?: ElementColumn | null;
  damage?: number;
  hits?: number;
  crits?: number;
  kills?: number;
  healingDone?: number;
  healingReceived?: number;
  damageTaken?: number;
  manaRestored?: number;
  manaDrained?: number;
  durationMs?: number;
  xp?: number;
  gold?: number;
}

/**
 * Writes `capture_stat` rows directly. The read slice is what is under test here, not the ingest
 * rollup that normally fills this table — that has its own integration coverage on the repository.
 */
export async function seedCaptureStatFactory(
  db: IntegrationTestDatabase,
  options: SeedCaptureStatOptionsType,
): Promise<void> {
  await db.insert(captureStat).values({
    captureId: options.captureId,
    segment: options.segment,
    characterId: options.characterId ?? null,
    element: options.element ?? null,
    damage: options.damage ?? 0,
    hits: options.hits ?? 0,
    crits: options.crits ?? 0,
    kills: options.kills ?? 0,
    healingDone: options.healingDone ?? 0,
    healingReceived: options.healingReceived ?? 0,
    damageTaken: options.damageTaken ?? 0,
    manaRestored: options.manaRestored ?? 0,
    manaDrained: options.manaDrained ?? 0,
    durationMs: options.durationMs ?? 0,
    xp: options.xp ?? 0,
    gold: options.gold ?? 0,
  });
}
