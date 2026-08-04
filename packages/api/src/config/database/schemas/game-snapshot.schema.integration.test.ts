import { sql } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../integration-test.setup';
import {
  COMBAT_EVENT_KIND_VALUES,
  ELEMENT_VALUES,
  EQUIP_SLOT_VALUES,
  IMBUEMENT_TIER_VALUES,
  SPELL_ELEMENT_VALUES,
  SPELL_GROUP_VALUES,
  TIER_VALUES,
  VOCATION_VALUES,
} from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const mockSnapshot = {
    bundleUrl: 'https://baiakidle.com/jogar/assets/index-Bso2MvjM.js',
    sha256: 'a'.repeat(64),
    fetchedAt: new Date('2026-01-01T00:00:00.000Z'),
    monsterMult: {
      config: { monster: { hp: 200, atk: 200, def: 150, exp: 100 } },
      defaults: { monster: { hp: 100, atk: 100, def: 100, exp: 100 } },
    },
    activeEvents: { events: [{ id: 'ev_mrwbwy772nh79', name: 'Bonus Skill', enabled: true }] },
  };

  return { sut: harness.db, harness, mockSnapshot };
}

async function enumValues(db: Awaited<ReturnType<typeof makeSut>>['sut'], typeName: string) {
  const result = await db.execute<{ value: string }>(sql`
    SELECT e.enumlabel AS value
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = ${typeName}
    ORDER BY e.enumsortorder
  `);

  return result.rows.map((row) => row.value);
}

describe('game_snapshot schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('shared enums', () => {
    it.each([
      ['Vocation', VOCATION_VALUES],
      ['Element', ELEMENT_VALUES],
      ['EquipSlot', EQUIP_SLOT_VALUES],
      ['CombatEventKind', COMBAT_EVENT_KIND_VALUES],
      ['Tier', TIER_VALUES],
      ['ImbuementTier', IMBUEMENT_TIER_VALUES],
      ['SpellGroup', SPELL_GROUP_VALUES],
      ['SpellElement', SPELL_ELEMENT_VALUES],
    ])('should create the %s type with exactly its declared value set', async (name, values) => {
      const { sut } = await makeSut();

      expect(await enumValues(sut, name)).toEqual([...values]);
    });
  });

  describe('insert', () => {
    it('should read back the monster_mult json key for key', async () => {
      const { sut, mockSnapshot } = await makeSut();

      await sut.insert(gameSnapshot).values(mockSnapshot);
      const row = firstRow(await sut.select().from(gameSnapshot));

      expect(row.monsterMult).toEqual(mockSnapshot.monsterMult);
      expect(row.activeEvents).toEqual(mockSnapshot.activeEvents);
      expect(row.bundleUrl).toBe(mockSnapshot.bundleUrl);
    });

    it('should reject a second snapshot carrying a duplicate sha256', async () => {
      const { sut, mockSnapshot } = await makeSut();
      await sut.insert(gameSnapshot).values(mockSnapshot);

      const error = await rejectedDatabaseError(
        sut.insert(gameSnapshot).values({ ...mockSnapshot, bundleUrl: 'https://any-other-url' }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('game_snapshot_sha256_key');
    });
  });
});
