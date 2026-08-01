import { createHash } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { gameSnapshot } from '../schemas/game-snapshot.schema';
import type { ReferenceSources } from './reference-source.type';
import type { SeederDatabase } from './static-data.seeder';

/**
 * The provenance row every reference table points at. One row per distinct set of source payloads —
 * re-running the ingest over an unchanged bundle **reuses** the existing row rather than inserting a
 * second one, so the unique constraint on `sha256` is a normal path, not an error.
 */

export interface ResolvedGameSnapshot {
  snapshotId: number;
  /** True when the sources hashed to a snapshot that already existed. */
  reused: boolean;
}

/** Keys the extractor stamps onto a payload; they describe the fetch, not the game state. */
function isProvenanceKey(key: string): boolean {
  return key.startsWith('_');
}

/**
 * Serialises a parsed source with its object keys sorted at every depth, so two runs that parsed the
 * same data in a different key order hash identically. Arrays keep their order — position is
 * meaningful in the sources (loot entries, hunt spawn weights).
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, entryValue]) => `${JSON.stringify(key)}:${canonicalJson(entryValue)}`);

    return `{${entries.join(',')}}`;
  }

  return JSON.stringify(value) ?? 'null';
}

/** The source object stripped of the extractor's provenance keys. */
function payloadOf(source: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(source).filter(([key]) => !isProvenanceKey(key)),
  ) as Record<string, unknown>;
}

/**
 * The digest over every source payload, in a fixed order. Provenance keys are excluded on purpose:
 * `_fetched` and the extractor's scratch paths change on every run without the game having changed.
 */
export function sourcesSha256(sources: ReferenceSources): string {
  const payloads = [
    sources.serverConfig,
    sources.monsters,
    sources.hunts,
    sources.bosses,
    sources.resistConflicts,
    sources.items,
    sources.talentTrees,
  ].map((source) => canonicalJson(payloadOf(source)));

  return createHash('sha256').update(payloads.join('')).digest('hex');
}

export function snapshotBundleUrl(sources: ReferenceSources): string {
  const bundleUrl = sources.monsters._source;

  if (bundleUrl === undefined || bundleUrl.length === 0) {
    throw new Error('data/monsters.json is missing the `_source` bundle URL the extractor writes');
  }

  return bundleUrl;
}

export function snapshotFetchedAt(sources: ReferenceSources): Date {
  const fetched = sources.serverConfig._fetched;
  const fetchedAt = fetched === undefined ? new Date(Number.NaN) : new Date(fetched);

  if (Number.isNaN(fetchedAt.getTime())) {
    throw new Error('data/server-config.json is missing a parseable `_fetched` timestamp');
  }

  return fetchedAt;
}

export async function resolveGameSnapshot(
  db: SeederDatabase,
  sources: ReferenceSources,
): Promise<ResolvedGameSnapshot> {
  const sha256 = sourcesSha256(sources);

  const inserted = await db
    .insert(gameSnapshot)
    .values({
      bundleUrl: snapshotBundleUrl(sources),
      sha256,
      fetchedAt: snapshotFetchedAt(sources),
      monsterMult: sources.serverConfig['adminConfig.monsterMult'],
      activeEvents: sources.serverConfig['adminConfig.events'],
    })
    .onConflictDoNothing({ target: gameSnapshot.sha256 })
    .returning({ id: gameSnapshot.id });

  const [insertedRow] = inserted;

  if (insertedRow !== undefined) {
    return { snapshotId: insertedRow.id, reused: false };
  }

  const [existingRow] = await db
    .select({ id: gameSnapshot.id })
    .from(gameSnapshot)
    .where(eq(gameSnapshot.sha256, sha256));

  if (existingRow === undefined) {
    throw new Error(`game_snapshot ${sha256} was neither inserted nor found`);
  }

  return { snapshotId: existingRow.id, reused: true };
}
