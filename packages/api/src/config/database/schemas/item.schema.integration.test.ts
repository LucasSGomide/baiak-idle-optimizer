import { eq, sql } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../integration-test.setup';
import { seedGameSnapshotFactory } from './game-snapshot.schema.integration.mock';
import { imbuement } from './imbuement.schema';
import { item, itemAttr } from './item.schema';
import { spell } from './spell.schema';
import { talentNode, talentNodeEffect } from './talent-node.schema';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const mockItem = {
    gameKey: 'falcon battleaxe',
    slot: 'weapon' as const,
    vocs: ['knight' as const],
    level: 300,
    atk: 57,
    def: 33,
    wt: 'axe',
    twoHanded: true,
    elementalBond: 'physical' as const,
    imbSlots: 2,
    imbCats: ['critical hit', 'life leech'],
    absorb: { energy: 12 },
    skills: { melee: 4 },
    element: { type: 'energy', atk: 47 },
    augments: [{ spell: 'eternal winter', kind: 'dmg', value: 6 }],
  };

  const mockSpell = {
    words: 'exori dir san',
    name: 'Divine Empowerment',
    vocs: ['paladin' as const],
    element: 'holy' as const,
    level: 100,
    manaCost: 200,
    cooldownMs: 6_000,
    groupCooldownMs: 2_000,
    groupName: 'attack' as const,
  };

  const mockImbuement = {
    gameKey: 'strike:powerful',
    gameId: 'strike',
    name: 'Strike',
    category: 'critical hit',
    tier: 'powerful' as const,
    effectKey: 'critDmg',
    value: 40,
    goldCost: 250_000,
    durationMs: 86_400_000,
  };

  return { sut: harness.db, harness, mockItem, mockSpell, mockImbuement };
}

describe('item, talent, spell and imbuement schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('natural keys', () => {
    it('should constrain every catalog table to a unique game key', async () => {
      const { sut, mockItem, mockSpell, mockImbuement } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const provenance = {
        firstSeenSnapshotId: seedSnapshotId,
        lastSeenSnapshotId: seedSnapshotId,
      };

      await sut.insert(item).values({ ...mockItem, ...provenance });
      await sut.insert(talentNode).values({
        gameKey: 'k_fury',
        vocation: 'knight',
        name: 'Fury',
        tier: 0,
        col: 1,
        kind: 'small',
        cost: 1,
        maxRank: 10,
        ...provenance,
      });
      await sut.insert(spell).values({ ...mockSpell, ...provenance });
      await sut.insert(imbuement).values({ ...mockImbuement, ...provenance });

      const violations = [
        await rejectedDatabaseError(sut.insert(item).values({ ...mockItem, ...provenance })),
        await rejectedDatabaseError(
          sut.insert(talentNode).values({
            gameKey: 'k_fury',
            vocation: 'knight',
            name: 'Fury',
            tier: 0,
            col: 1,
            kind: 'small',
            cost: 1,
            maxRank: 10,
            ...provenance,
          }),
        ),
        await rejectedDatabaseError(sut.insert(spell).values({ ...mockSpell, ...provenance })),
        await rejectedDatabaseError(
          sut.insert(imbuement).values({
            ...mockImbuement,
            ...provenance,
          }),
        ),
      ];

      expect(violations.map((error) => error.constraint)).toEqual([
        'item_game_key_key',
        'talent_node_game_key_key',
        // Spells have no game key — the incantation is the natural key `cast_event.words` joins on.
        'spell_words_key',
        'imbuement_game_key_key',
      ]);
      expect(violations.every((error) => error.code === PG_ERROR.UNIQUE_VIOLATION)).toBe(true);
    });

    it('should upsert an item by game key, leaving one row with the second values', async () => {
      const { sut, mockItem } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const provenance = {
        firstSeenSnapshotId: seedSnapshotId,
        lastSeenSnapshotId: seedSnapshotId,
      };

      await sut.insert(item).values({ ...mockItem, ...provenance });
      await sut
        .insert(item)
        .values({ ...mockItem, atk: 61, ...provenance })
        .onConflictDoUpdate({ target: item.gameKey, set: { atk: 61 } });

      const rows = await sut.select().from(item);

      expect(rows).toHaveLength(1);
      expect(firstRow(rows).atk).toBe(61);
    });
  });

  describe('nested fields', () => {
    it('should round-trip absorb, skills, imb and augments with their structure intact', async () => {
      const { sut, mockItem } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);

      await sut.insert(item).values({
        ...mockItem,
        firstSeenSnapshotId: seedSnapshotId,
        lastSeenSnapshotId: seedSnapshotId,
      });
      const row = firstRow(await sut.select().from(item));

      expect(row.absorb).toEqual(mockItem.absorb);
      expect(row.skills).toEqual(mockItem.skills);
      expect(row.element).toEqual(mockItem.element);
      expect(row.augments).toEqual(mockItem.augments);
      expect(row.imbSlots).toBe(2);
      expect(row.imbCats).toEqual(mockItem.imbCats);
      expect(row.vocs).toEqual(['knight']);
    });

    it('should reject a slot value outside the EquipSlot enum', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);

      const error = await rejectedDatabaseError(
        sut.execute(sql`
          INSERT INTO item (game_key, slot, first_seen_snapshot_id, last_seen_snapshot_id)
          VALUES ('any-item', 'backpack', ${seedSnapshotId}::bigint, ${seedSnapshotId}::bigint)
        `),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
      expect(error.message).toMatch(/invalid input value for enum "EquipSlot"/);
    });
  });

  describe('referential integrity', () => {
    it('should cascade an item delete to item_attr and a talent_node delete to its effects', async () => {
      const { sut, mockItem } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const provenance = {
        firstSeenSnapshotId: seedSnapshotId,
        lastSeenSnapshotId: seedSnapshotId,
      };

      const itemRow = firstRow(
        await sut
          .insert(item)
          .values({ ...mockItem, ...provenance })
          .returning({ id: item.id }),
      );
      await sut
        .insert(itemAttr)
        .values({ itemId: itemRow.id, attrKey: 'absorb.energy', value: 12 });

      const nodeRow = firstRow(
        await sut
          .insert(talentNode)
          .values({
            gameKey: 'k_fury',
            vocation: 'knight',
            name: 'Fury',
            tier: 0,
            col: 1,
            kind: 'small',
            cost: 1,
            maxRank: 10,
            ...provenance,
          })
          .returning({ id: talentNode.id }),
      );
      await sut
        .insert(talentNodeEffect)
        .values({ nodeId: nodeRow.id, effectKey: 'atkPct', value: 1.5 });

      await sut.delete(item).where(eq(item.id, itemRow.id));
      await sut.delete(talentNode).where(eq(talentNode.id, nodeRow.id));

      expect(await sut.select().from(itemAttr)).toEqual([]);
      expect(await sut.select().from(talentNodeEffect)).toEqual([]);
    });
  });
});
