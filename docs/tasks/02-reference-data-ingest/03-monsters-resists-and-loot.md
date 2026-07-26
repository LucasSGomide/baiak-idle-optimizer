# 03 — Monsters, resistances and loot

**Roadmap:** [02](../../roadmap/02-reference-data-ingest.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The 276 monsters are the root reference set — hunts FK to them and loot is what links them to the
  item catalog. This slice also lands the settled `BASE` vs `OVERRIDE` resistance decision and the
  audit table that records the 60 immunities the merge drops.

## Technical details
- **Database** — populate `monster` (276), `monster_resist` (7 rows each) and `monster_loot`
  (1,235 distinct item refs) from `data/monsters.json`. Tables already exist.
- **Back-end** — `data/monsters.json` is keyed by game key; `dmg: [min, max]` maps to
  `dmg_min` / `dmg_max`. Fields absent from a given monster stay null.
- **Database** — resolve the `BASE` vs `OVERRIDE` resistance conflict as `OVERRIDE`. This is already
  settled empirically (bestiary + live combat capture, 2026-07-25): `OVERRIDE` wins on the server
  too. `data/monsters.json` is **already the merged result**, so the seeder writes `resist` as-is —
  do not re-merge anything.
- **Database** — the seven-element set is closed, so every monster gets exactly seven
  `monster_resist` rows; an element absent from the merged `resist` object is written as `0`, which
  is what an absent key means in the client.
- **Database** — keep `resist-table-conflicts.json` as a seeded audit table: new schema module
  `config/database/schemas/resist-conflict.schema.ts`, one row per dropped element
  (`monster_id`, `element`, `base_value`), unique on `(monster_id, element)`. 60 monsters, each
  with one or more dropped elements. This is the record that survives if the game ever flips the
  behaviour.
- **Database** — `monster_loot.entry_index` is the entry's position in the source `loot` array, not
  the item name: 62 entries repeat an item within one monster. `item_key` stays plain text,
  deliberately not an FK — task 05 asserts the coverage.
- **Seeders** — `config/database/seeders/reference/monsters.seeder.ts`, appended explicitly to the
  `seeders` list — barrels are banned.
- **Back-end** — upsert by `game_key`; `first_seen_snapshot_id` is set on insert only,
  `last_seen_snapshot_id` on every run. A monster's resist and loot children are replaced by the
  run, keyed on their own unique constraints.

## Acceptance criteria
- [x] `(integration)` seeding inserts 276 `monster` rows and exactly 7 `monster_resist` rows per
      monster
- [x] `(integration)` `dragon` reads back `fire` resist `0`, not `100` — the `OVERRIDE` resolution
- [x] `(integration)` `dragon` has a `resist_conflict` row recording the dropped `fire` 100 from
      `BASE`, and 60 monsters have at least one conflict row
- [x] `(integration)` `monster_loot` holds every entry of a monster whose source list repeats an
      item, distinguished by `entry_index`
- [x] `(integration)` re-running the seeder leaves the same row counts and does not duplicate resist
      or loot rows
- [x] `(unit)` the mapper turns a parsed `monsters.json` entry into the domain monster without
      importing the Drizzle schema (gotcha #3)

## References
- `wiki/10-hunts-e-monstros.md` — the `BASE` / `OVERRIDE` shallow merge and the resolved immunity
  conflict (60 monsters, `OVERRIDE` wins).
- `scripts/extract_catalog.py` — locates tables by code shape, never by variable name or offset;
  writes `_base_only` and the conflict list.
- `data/monsters.json`, `data/resist-table-conflicts.json`.
- `docs/gotchas.md` #3 (domain ≠ schema).
- `packages/api/src/config/database/schemas/monster.schema.ts` — the target tables and their
  documented upsert keys.

## Implement with
`/api-feature`, tests via `/api-test`
