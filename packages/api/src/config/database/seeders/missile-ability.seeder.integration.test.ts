import { eq } from 'drizzle-orm';

import { CombatSourceKind } from '../../../domain/value-object/combat-source-kind.enum';
import { MissileConfidence } from '../../../domain/value-object/missile-confidence.enum';
import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../integration-test.setup';
import { missileAbility } from '../schemas/missile-ability.schema';
import { seedMissileAbilities } from './missile-ability.seeder';
import type { ReferenceSources } from './reference-source.type';
import type { SeederContext } from './static-data.seeder';

/** What explorations/08 paired, and what the seeder must reproduce exactly. */
const MEASURED_SPELLS: [number, string][] = [
  [38, 'exori dir san'],
  [29, 'adori mas frigo'],
  [28, 'exori dir moe'],
  [35, 'exevo tempo mas san'],
];

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  // Our own measurement rather than game reference data, so it reads neither of these.
  const context: SeederContext = {
    db: harness.db,
    sources: {} as ReferenceSources,
    snapshotId: 0,
  };

  return { sut: seedMissileAbilities, harness, db: harness.db, context };
}

describe('seedMissileAbilities', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should seed the five measured pairings and nothing else', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const rows = await db.select().from(missileAbility);

    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.missileId).sort((left, right) => left - right)).toEqual([
      28, 29, 35, 37, 38,
    ]);
  });

  /**
   * Ids 15 (n=9) and 9 (n=7) matched neither a cast nor a swing — most likely monster ranged
   * attacks, unconfirmed. Seeding either would label somebody's damage with a guess.
   */
  it.each([15, 9])('should not seed missile id %s, which matched nothing', async (missileId) => {
    const { sut, db, context } = await makeSut();

    await sut(context);

    expect(
      await db.select().from(missileAbility).where(eq(missileAbility.missileId, missileId)),
    ).toEqual([]);
  });

  it('should seed missile id 37 as the basic attack, with no words', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const row = firstRow(
      await db.select().from(missileAbility).where(eq(missileAbility.missileId, 37)),
    );

    expect(row.sourceKind).toBe(CombatSourceKind.BASIC);
    expect(row.ability).toBeNull();
    expect(row.confidence).toBe(MissileConfidence.MEASURED);
  });

  it.each(MEASURED_SPELLS)('should seed missile id %s as the spell %s', async (id, ability) => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const row = firstRow(
      await db.select().from(missileAbility).where(eq(missileAbility.missileId, id)),
    );

    expect(row.sourceKind).toBe(CombatSourceKind.SPELL);
    expect(row.ability).toBe(ability);
    expect(row.confidence).toBe(MissileConfidence.MEASURED);
  });

  it('should record the evidence behind every row', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const rows = await db.select().from(missileAbility);

    expect(rows.every((row) => row.evidence.length > 0)).toBe(true);
  });

  it('should be idempotent — re-running leaves exactly five rows', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    await sut(context);

    expect(await db.select().from(missileAbility)).toHaveLength(5);
  });

  /**
   * The map is five ids from one three-minute capture, so it has to accept a row that a later
   * capture only suggests — and that row has to read as weaker than a measured one, not the same.
   */
  it('should store an unconfirmed pairing distinguishably from a measured one', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    await db.insert(missileAbility).values({
      missileId: 15,
      sourceKind: CombatSourceKind.SPELL,
      ability: 'unknown monster ranged attack',
      confidence: MissileConfidence.UNCONFIRMED,
      evidence: 'n=9 in the Prison capture, matched neither cast nor swing',
    });

    const rows = await db.select().from(missileAbility);

    expect(rows).toHaveLength(6);
    expect(rows.filter((row) => row.confidence === MissileConfidence.UNCONFIRMED)).toHaveLength(1);
    expect(rows.filter((row) => row.confidence === MissileConfidence.MEASURED)).toHaveLength(5);
  });

  it('should refuse a second row for the same missile id', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);

    const error = await rejectedDatabaseError(
      db.insert(missileAbility).values({
        missileId: 37,
        sourceKind: CombatSourceKind.SPELL,
        ability: 'something else entirely',
        confidence: MissileConfidence.UNCONFIRMED,
        evidence: 'a contradiction, which the natural key exists to refuse',
      }),
    );

    expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
    expect(error.constraint).toBe('missile_ability_missile_id_key');
  });
});
