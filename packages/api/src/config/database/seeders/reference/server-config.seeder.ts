import { sql } from 'drizzle-orm';

import { rarityAttribute } from '../../schemas/rarity-attribute.schema';
import { vocation } from '../../schemas/vocation.schema';
import type { SeederContext } from '../static-data.seeder';

/**
 * The two closed, hand-maintained sets: per-level vocation gains and the 32 rarity attributes.
 *
 * Neither is parsed from `data/*.json` — no extraction pass produces them yet, so the constants live
 * here. Keeping the game's numeric attribute id as the natural key is what lets a character
 * snapshot's attribute ids join straight onto `rarity_attribute`.
 */

/** `docs/knowledge-base/wiki/04-vocacoes.md` — HP and mana gained per level. */
const VOCATION_GAINS = [
  { vocation: 'knight', hpPerLevel: 15, manaPerLevel: 5 },
  { vocation: 'paladin', hpPerLevel: 10, manaPerLevel: 15 },
  { vocation: 'sorcerer', hpPerLevel: 5, manaPerLevel: 30 },
  { vocation: 'druid', hpPerLevel: 5, manaPerLevel: 30 },
  { vocation: 'monk', hpPerLevel: 13, manaPerLevel: 8 },
] as const;

/**
 * Game id → (name, value per attribute level, whether that value is a percentage). Hand-carried from
 * the Python reference script that first mapped them, which has since been deleted — this is now the
 * only place the 32 entries live.
 */
const RARITY_ATTRIBUTES = [
  { gameId: 1, name: 'Weapon Attack', perLevel: 1.0, isPct: true },
  { gameId: 2, name: 'Defense', perLevel: 2.0, isPct: false },
  { gameId: 3, name: 'Armor', perLevel: 1.0, isPct: false },
  { gameId: 4, name: 'Onslaught', perLevel: 0.5, isPct: true },
  { gameId: 5, name: 'Crit Chance', perLevel: 0.35, isPct: true },
  { gameId: 6, name: 'Crit Damage', perLevel: 1.5, isPct: true },
  { gameId: 7, name: 'Life Leech', perLevel: 0.4, isPct: true },
  { gameId: 8, name: 'Mana Leech', perLevel: 0.4, isPct: true },
  { gameId: 9, name: 'Loot', perLevel: 1.0, isPct: true },
  { gameId: 10, name: 'Exp', perLevel: 1.0, isPct: true },
  { gameId: 11, name: 'Protect All', perLevel: 0.17, isPct: true },
  { gameId: 12, name: 'Protect Fire', perLevel: 0.5, isPct: true },
  { gameId: 13, name: 'Protect Earth', perLevel: 0.5, isPct: true },
  { gameId: 14, name: 'Protect Energy', perLevel: 0.5, isPct: true },
  { gameId: 15, name: 'Protect Ice', perLevel: 0.5, isPct: true },
  { gameId: 16, name: 'Protect Holy', perLevel: 0.5, isPct: true },
  { gameId: 17, name: 'Protect Death', perLevel: 0.5, isPct: true },
  { gameId: 18, name: 'Attack Speed', perLevel: 0.5, isPct: true },
  { gameId: 19, name: 'Spell Damage', perLevel: 0.5, isPct: true },
  { gameId: 20, name: 'Spell Healing', perLevel: 0.5, isPct: true },
  { gameId: 21, name: 'Max HP', perLevel: 0.5, isPct: true },
  { gameId: 22, name: 'Max Mana', perLevel: 0.5, isPct: true },
  { gameId: 23, name: 'HP Regen', perLevel: 0.08, isPct: true },
  { gameId: 24, name: 'MP Regen', perLevel: 0.08, isPct: true },
  { gameId: 25, name: 'Execute', perLevel: 0.25, isPct: true },
  { gameId: 26, name: 'Frenzy', perLevel: 0.25, isPct: true },
  { gameId: 27, name: 'Fire Damage', perLevel: 0.5, isPct: true },
  { gameId: 28, name: 'Earth Damage', perLevel: 0.5, isPct: true },
  { gameId: 29, name: 'Energy Damage', perLevel: 0.5, isPct: true },
  { gameId: 30, name: 'Ice Damage', perLevel: 0.5, isPct: true },
  { gameId: 31, name: 'Holy Damage', perLevel: 0.5, isPct: true },
  { gameId: 32, name: 'Death Damage', perLevel: 0.5, isPct: true },
] as const;

export async function seedServerConfig({ db, snapshotId }: SeederContext): Promise<void> {
  await db
    .insert(vocation)
    .values(
      VOCATION_GAINS.map((gain) => ({
        ...gain,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })),
    )
    .onConflictDoUpdate({
      target: vocation.vocation,
      set: {
        hpPerLevel: sql`excluded.hp_per_level`,
        manaPerLevel: sql`excluded.mana_per_level`,
        lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
        updatedAt: sql`now()`,
      },
    });

  await db
    .insert(rarityAttribute)
    .values(
      RARITY_ATTRIBUTES.map((attribute) => ({
        ...attribute,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })),
    )
    .onConflictDoUpdate({
      target: rarityAttribute.gameId,
      set: {
        name: sql`excluded.name`,
        perLevel: sql`excluded.per_level`,
        isPct: sql`excluded.is_pct`,
        lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
        updatedAt: sql`now()`,
      },
    });
}
