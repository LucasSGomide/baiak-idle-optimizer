-- Backfill before tightening. A database that has taken character snapshots already has
-- `imbuement` rows: the old `resolveImbuementIds` get-or-created a `<key>:<tier>` row with null
-- effect values for every imbuement it observed, and `snapshot_imbuement` references them, so they
-- are backfilled in place rather than deleted.
--
-- The values below are the bundle's, frozen at this migration. `db:seed:reference` overwrites all
-- of them on its next run — this exists so the constraints below can be applied at all, and so a
-- migrated database is correct even before it is reseeded.
ALTER TABLE "imbuement" ADD COLUMN "bonus_effect_key" text;--> statement-breakpoint
ALTER TABLE "imbuement" ADD COLUMN "bonus_value" double precision;--> statement-breakpoint

UPDATE "imbuement" SET
  "gold_cost" = COALESCE("gold_cost", CASE "tier"
    WHEN 'basic' THEN 7500 WHEN 'intricate' THEN 60000 ELSE 250000 END),
  "duration_ms" = COALESCE("duration_ms", 86400000);--> statement-breakpoint

UPDATE "imbuement" AS i SET
  "category" = COALESCE(i."category", v.category),
  "effect_key" = COALESCE(i."effect_key", v.effect_key),
  "value" = COALESCE(i."value", CASE i."tier"
    WHEN 'basic' THEN v.basic WHEN 'intricate' THEN v.intricate ELSE v.powerful END),
  "bonus_effect_key" = CASE WHEN v.game_id = 'strike' THEN 'critChance' ELSE i."bonus_effect_key" END,
  "bonus_value" = CASE WHEN v.game_id = 'strike' THEN 5 ELSE i."bonus_value" END
FROM (VALUES
  ('vampirism', 'life leech', 'lifeLeech', 5, 10, 25),
  ('void', 'mana leech', 'manaLeech', 3, 5, 8),
  ('strike', 'critical hit', 'critDmg', 5, 15, 40),
  ('scorch', 'elemental damage', 'convert_fire', 10, 25, 50),
  ('frost', 'elemental damage', 'convert_ice', 10, 25, 50),
  ('electrify', 'elemental damage', 'convert_energy', 10, 25, 50),
  ('venom', 'elemental damage', 'convert_earth', 10, 25, 50),
  ('reap', 'elemental damage', 'convert_death', 10, 25, 50),
  ('dragonhide', 'elemental protection fire', 'absorb_fire', 3, 8, 15),
  ('quarascale', 'elemental protection ice', 'absorb_ice', 3, 8, 15),
  ('cloudfabric', 'elemental protection energy', 'absorb_energy', 3, 8, 15),
  ('snakeskin', 'elemental protection earth', 'absorb_earth', 3, 8, 15),
  ('demonpresence', 'elemental protection holy', 'absorb_holy', 3, 8, 15),
  ('lichshroud', 'elemental protection death', 'absorb_death', 2, 5, 10),
  ('slash', 'skillboost sword', 'melee', 1, 2, 4),
  ('chop', 'skillboost axe', 'melee', 1, 2, 4),
  ('bash', 'skillboost club', 'melee', 1, 2, 4),
  ('precision', 'skillboost distance', 'distance', 1, 2, 4),
  ('punch', 'skillboost fist', 'fist', 1, 2, 4),
  ('blockade', 'skillboost shielding', 'shielding', 1, 2, 4),
  ('epiphany', 'skillboost magic level', 'magic', 1, 2, 4),
  ('swiftness', 'increase speed', 'moveSpeed', 10, 15, 30)
) AS v(game_id, category, effect_key, basic, intricate, powerful)
WHERE split_part(i."game_key", ':', 1) = v.game_id;--> statement-breakpoint

-- Anything the table above does not name is an imbuement the game added since; there is nothing
-- honest to backfill it with, so it goes rather than blocking the migration. It carries no data of
-- its own, and the next `db:seed:reference` recreates it properly.
DELETE FROM "imbuement" AS i
WHERE i."category" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "snapshot_imbuement" s WHERE s."imbuement_id" = i."id");--> statement-breakpoint

ALTER TABLE "imbuement" ALTER COLUMN "category" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "imbuement" ALTER COLUMN "effect_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "imbuement" ALTER COLUMN "value" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "imbuement" ALTER COLUMN "gold_cost" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "imbuement" ALTER COLUMN "duration_ms" SET NOT NULL;
