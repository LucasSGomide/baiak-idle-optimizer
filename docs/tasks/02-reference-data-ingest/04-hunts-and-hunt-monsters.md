# 04 — Hunts and their spawn tables

**Roadmap:** [02](../../roadmap/02-reference-data-ingest.md) · **Scope:** back-end · **Depends on:** 03

## Context
- 60 hunts, each a weighted spawn list over monsters. `hunt_monster.monster_id` is a real FK, so
  this can only land once monsters exist. Hunt selection (roadmap 11) and every per-hunt measurement
  join through these two tables.

## Technical details
- **Database** — populate `hunt` (60) and `hunt_monster` from `data/hunts.json`. Tables already
  exist; upsert by `game_key`, which is the source `id` (`troll-cave`).
- **Database** — `hunt_monster.position` preserves the order of the source `monsters` array, which
  `weights` is parallel to. Only one hunt (`giant-spider`) carries explicit weights; everywhere else
  `weight` is null and the spawn is uniform.
- **Back-end** — resolve each entry's monster game key to a `monster.id`. An unresolvable key is a
  hard failure of the run, not a skipped row — it means the catalog and the hunt table disagree.
- **Database** — `hunt.boss_monster_id` stays **null** in this slice. Nothing in `data/hunts.json`
  names a stage boss, and `data/bosses.json` keys its 96 entries by their own ids, none of which
  match a hunt id. Populating it needs a bundle extraction pass that does not exist yet; the column
  is left nullable and unset rather than guessed at.
- **Back-end** — `data/bosses.json` is **not** seeded here. Its payload (`rarity`, `summons`,
  `summonCount`, `minLevel`) has no columns in the current schema; boss reference data belongs to
  roadmap 12.
- **Seeders** — `config/database/seeders/reference/hunts.seeder.ts`, appended explicitly to the
  `seeders` list — barrels are banned.
- **Back-end** — `first_seen_snapshot_id` on insert only, `last_seen_snapshot_id` on every run.

## Acceptance criteria
- [x] `(integration)` seeding inserts 60 `hunt` rows, each with `game_key`, `name`, `min_level`,
      `max_alive` and `spawn_ms` from the source
- [x] `(integration)` `troll-cave` has two `hunt_monster` rows at positions 0 and 1 resolving to the
      `troll` and `swamp_troll` monster rows, both with a null weight
- [x] `(integration)` `giant-spider` has three `hunt_monster` rows carrying weights 55, 30 and 15 in
      source order
- [x] `(integration)` a hunt referencing an unknown monster game key fails the run instead of
      inserting a partial hunt
- [x] `(integration)` re-running the seeder leaves 60 hunts and does not duplicate `hunt_monster`
      rows
- [x] `(unit)` the mapper builds the domain hunt from a parsed `hunts.json` entry without importing
      the Drizzle schema (gotcha #3)

## References
- `data/hunts.json` — 60 entries, `{ id, name, minLevel, monsters, weights?, maxAlive, spawnMs }`.
- `data/bosses.json` — 96 entries, deliberately out of scope here.
- `packages/api/src/config/database/schemas/hunt.schema.ts` — target tables, both unique
  constraints, and the `set null` on `boss_monster_id`.
- `wiki/10-hunts-e-monstros.md` — hunt mechanics and spawn behaviour.
- `docs/gotchas.md` #3 (domain ≠ schema).

## Implement with
`/api-feature`, tests via `/api-test`
