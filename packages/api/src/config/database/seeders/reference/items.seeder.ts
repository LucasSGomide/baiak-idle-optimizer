import { sql } from 'drizzle-orm';

import { item, itemAttr } from '../../schemas/item.schema';
import { monsterLoot } from '../../schemas/monster.schema';
import { chunked, type SeederContext, type SeederDatabase } from '../static-data.seeder';
import { toItemValues } from './item.mapper';

/**
 * The 9,760-item catalog and its flattened `item_attr` rows.
 *
 * Runs after `seedMonsters` so it can close the loop on loot: every distinct
 * `monster_loot.item_key` must resolve to an item — coverage is 1,235/1,235 today and a regression
 * is a hard failure of the run, not a warning.
 */
export async function seedItems({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const items = Object.entries(sources.items.items).map(([gameKey, source]) =>
    toItemValues(gameKey, source),
  );

  await upsertItems(db, items, snapshotId);
  await replaceItemAttrs(db, items);
  await assertLootCoverage(db);
}

type ItemValuesList = ReturnType<typeof toItemValues>[];

async function upsertItems(
  db: SeederDatabase,
  items: ItemValuesList,
  snapshotId: number,
): Promise<void> {
  // ~50 bound parameters per row; 200 rows per statement stays well inside the 65,535 cap.
  for (const batch of chunked(items, 200)) {
    await db
      .insert(item)
      .values(
        batch.map(({ attrs: _attrs, ...values }) => ({
          ...values,
          firstSeenSnapshotId: snapshotId,
          lastSeenSnapshotId: snapshotId,
        })),
      )
      .onConflictDoUpdate({
        target: item.gameKey,
        set: {
          abbr: sql`excluded.abbr`,
          color: sql`excluded.color`,
          value: sql`excluded.value`,
          goldCost: sql`excluded.gold_cost`,
          slot: sql`excluded.slot`,
          vocs: sql`excluded.vocs`,
          level: sql`excluded.level`,
          atk: sql`excluded.atk`,
          def: sql`excluded.def`,
          wt: sql`excluded.wt`,
          twoHanded: sql`excluded.two_handed`,
          range: sql`excluded.range`,
          ammoType: sql`excluded.ammo_type`,
          quiver: sql`excluded.quiver`,
          stackable: sql`excluded.stackable`,
          charges: sql`excluded.charges`,
          durationSec: sql`excluded.duration_sec`,
          breakChance: sql`excluded.break_chance`,
          hitChance: sql`excluded.hit_chance`,
          maxHitChance: sql`excluded.max_hit_chance`,
          manaShot: sql`excluded.mana_shot`,
          moveSpeed: sql`excluded.move_speed`,
          reflect: sql`excluded.reflect`,
          cleave: sql`excluded.cleave`,
          chain: sql`excluded.chain`,
          area: sql`excluded.area`,
          missile: sql`excluded.missile`,
          hitEffect: sql`excluded.hit_effect`,
          wandMin: sql`excluded.wand_min`,
          wandMax: sql`excluded.wand_max`,
          perfectShotDmg: sql`excluded.perfect_shot_dmg`,
          perfectShotRange: sql`excluded.perfect_shot_range`,
          hpRegen: sql`excluded.hp_regen`,
          mpRegen: sql`excluded.mp_regen`,
          manaShield: sql`excluded.mana_shield`,
          mShieldFlat: sql`excluded.m_shield_flat`,
          mShieldPct: sql`excluded.m_shield_pct`,
          elementalBond: sql`excluded.elemental_bond`,
          imbSlots: sql`excluded.imb_slots`,
          imbCats: sql`excluded.imb_cats`,
          absorb: sql`excluded.absorb`,
          skills: sql`excluded.skills`,
          bonus: sql`excluded.bonus`,
          element: sql`excluded.element`,
          augments: sql`excluded.augments`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }
}

async function replaceItemAttrs(db: SeederDatabase, items: ItemValuesList): Promise<void> {
  const idRows = await db.select({ id: item.id, gameKey: item.gameKey }).from(item);
  const idByGameKey = new Map(idRows.map((row) => [row.gameKey, row.id]));

  const rows = items.flatMap((values) => {
    const itemId = idByGameKey.get(values.gameKey);

    if (itemId === undefined) {
      throw new Error(`Item "${values.gameKey}" was not inserted`);
    }

    return values.attrs.map((attr) => ({ itemId, ...attr }));
  });

  // Replaced wholesale — an item whose stat block shrank must not keep stale rows.
  await db.delete(itemAttr);

  for (const batch of chunked(rows, 1_000)) {
    await db.insert(itemAttr).values(batch);
  }
}

/** Every distinct `monster_loot.item_key` resolves to an `item.game_key` — no orphans, ever. */
async function assertLootCoverage(db: SeederDatabase): Promise<void> {
  const orphans = await db
    .selectDistinct({ itemKey: monsterLoot.itemKey })
    .from(monsterLoot)
    .leftJoin(item, sql`${item.gameKey} = ${monsterLoot.itemKey}`)
    .where(sql`${item.id} IS NULL`);

  if (orphans.length > 0) {
    const keys = orphans.map((row) => row.itemKey);

    throw new Error(`${orphans.length} monster_loot item keys have no item: ${keys.join(', ')}`);
  }
}
