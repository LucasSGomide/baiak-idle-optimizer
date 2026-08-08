import {
  firstRow,
  type IntegrationTestDatabase,
} from '../../config/database/integration-test.setup';
import { capture, captureMember } from '../../config/database/schemas/capture.schema';
import { character, characterSnapshot } from '../../config/database/schemas/character.schema';
import type {
  CAPTURE_KIND_VALUES,
  HETEROGENEITY_REASON_VALUES,
} from '../../config/database/schemas/enums.schema';
import { hunt } from '../../config/database/schemas/hunt.schema';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';

type HeterogeneityReasonColumn = (typeof HETEROGENEITY_REASON_VALUES)[number];
type CaptureKindColumn = (typeof CAPTURE_KIND_VALUES)[number];

/**
 * Seeds the rows `GET /captures` reads, without going through the loader — the read slice is what
 * is under test, not the ingestion that fills these columns.
 */

export async function seedHuntFactory(
  db: IntegrationTestDatabase,
  gameSnapshotId: number,
  name = 'Troll Cave',
) {
  const row = firstRow(
    await db
      .insert(hunt)
      .values({
        gameKey: name.toLowerCase().replaceAll(' ', '-'),
        name,
        minLevel: 8,
        firstSeenSnapshotId: gameSnapshotId,
        lastSeenSnapshotId: gameSnapshotId,
      })
      .returning({ id: hunt.id }),
  );

  return { seedHuntId: row.id };
}

/** A character plus one snapshot per requested `(level, capturedAt)` pair. */
export async function seedCharacterWithSnapshotsFactory(
  db: IntegrationTestDatabase,
  options: {
    gameSnapshotId: number;
    name: string;
    vocation: 'knight' | 'paladin' | 'sorcerer' | 'druid' | 'monk';
    snapshots: { level: number; capturedAt: Date }[];
  },
) {
  const characterRow = firstRow(
    await db
      .insert(character)
      .values({ gameId: `game-${options.name}`, name: options.name, vocation: options.vocation })
      .returning({ id: character.id }),
  );

  for (const snapshot of options.snapshots) {
    await db.insert(characterSnapshot).values({
      characterId: characterRow.id,
      gameSnapshotId: options.gameSnapshotId,
      capturedAt: snapshot.capturedAt,
      lastSeenAt: snapshot.capturedAt,
      level: snapshot.level,
      buildHash: `hash-${options.name}-${snapshot.level}`,
    });
  }

  return { seedCharacterId: characterRow.id };
}

export async function seedCaptureFactory(
  db: IntegrationTestDatabase,
  options: {
    gameSnapshotId: number;
    fileSha256: string;
    name?: string | null | undefined;
    startedAt: Date;
    endedAt?: Date | null;
    huntId?: number | null;
    isHeterogeneous?: boolean;
    reason?: HeterogeneityReason | null;
    heterogeneousAt?: Date | null;
    startSnapshotId?: number | null;
    memberCharacterIds?: number[];
    /** Omitted seeds the pre-2.7.0 shape: a capture whose file carried no `recorder-config`. */
    userscriptVersion?: string | null;
    /** Omitted seeds a hunt, which is what every capture before roadmap 50 is. */
    kind?: CaptureKindColumn;
  },
) {
  const row = firstRow(
    await db
      .insert(capture)
      .values({
        fileSha256: options.fileSha256,
        name: options.name ?? null,
        filePath: `measurements/${options.fileSha256.slice(0, 8)}.ndjson`,
        gameSnapshotId: options.gameSnapshotId,
        startedAt: options.startedAt,
        endedAt: options.endedAt ?? null,
        huntId: options.huntId ?? null,
        isHeterogeneous: options.isHeterogeneous ?? false,
        heterogeneityReason: (options.reason ?? null) as HeterogeneityReasonColumn | null,
        heterogeneousAt: options.heterogeneousAt ?? null,
        startSnapshotId: options.startSnapshotId ?? null,
        userscriptVersion: options.userscriptVersion ?? null,
        kind: options.kind ?? 'hunt',
      })
      .returning({ id: capture.id }),
  );

  const memberIds = options.memberCharacterIds ?? [];

  for (const [index, characterId] of memberIds.entries()) {
    await db.insert(captureMember).values({
      captureId: row.id,
      memberId: index,
      characterId,
      resolvedBy: 'cast_vote',
      voteCount: 100,
    });
  }

  return { seedCaptureId: row.id };
}
