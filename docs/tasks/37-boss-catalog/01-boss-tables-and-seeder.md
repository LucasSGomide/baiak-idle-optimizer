# 01 — Boss tables, rarity enum and seeder

**Roadmap:** [37](../../roadmap/37-boss-catalog.md) · **Scope:** back-end · **Depends on:** —

## Context
- `data/bosses.json` is the only reference file roadmap 02 never seeded. It holds 96 standalone
  bosses; monsters, hunts, items and talents all load today, this one does not.
- These are **not** the stage bosses. All 42 stage boss keys are also ordinary spawns of their own
  hunt, so a stage boss is the same monster scaled up and already reachable through
  `hunt.boss_monster_id`. None of the 96 appears as an ordinary spawn — each ships its own
  `monsters.json` entry. Overlap between the two sets is zero.
- The 96 boss monsters are **already in the database**. Roadmap 02 seeded all 276 `monsters.json`
  entries, so their resists, abilities and loot exist in `monster`, `monster_resist` and
  `monster_loot`. Only `min_level`, `rarity` and `summons` are missing, and this slice adds exactly
  those.
- Ships alone: the seeder run is verifiable on its own before anything reads the tables.

## Technical details
- **Database** — `boss(id, game_key unique, monster_id → monster, min_level, rarity, summon_count,
  first_seen_snapshot_id, last_seen_snapshot_id, updated_at)`, mirroring `hunt.schema.ts`, plus
  `boss_summon(boss_id → boss, monster_id → monster, position)`. All 4 summon refs resolve to real
  monsters, so `monster_id` is a genuine FK, not a text key.
- **Database** — `boss_rarity` enum (`bane | archfoe | nemesis`) declared in `enums.schema.ts`
  alongside `ELEMENT_VALUES`, with an explicit `enumName` so the Postgres type name is shared across
  schema, DTO and generated client (non-negotiable 3, gotcha #2). Never re-declare the values.
- **Database** — next migration is `0014`, generated with `pnpm db:generate`, committed.
- **Seeders** — a `SourceBoss` / `SourceBosses` type in `reference-source.type.ts` and a
  `bosses` read in `reference-source.util.ts`, matching how `hunts` is read today.
- **Seeders** — `reference/boss.mapper.ts` is pure, imports no table schema (gotcha #3), and is unit
  tested without a database.
- **Seeders** — `reference/bosses.seeder.ts` upserts by `game_key` and resolves `boss_key` →
  `monster.id` exactly as `hunts.seeder.ts:41` resolves its stage boss. An unresolvable key is a
  hard failure of the run, not a skipped row.
- **Seeders** — appended to the `seeders` list in `static-data.seeder.ts` **after** `seedMonsters`,
  since both FKs point at monster rows. Barrels are banned; import it explicitly.
- **Seeders** — `boss_summon` is replaced wholesale each run, the way `hunts.seeder.ts` replaces
  `hunt_monster`, so a boss whose summon list shrank keeps no stale rows.

## Acceptance criteria
- [x] `(integration)` migration `0014` creates `boss` with a unique constraint on `game_key` and
      `boss_summon` with FKs to both `boss` and `monster`
- [x] `(integration)` seeding writes 96 `boss` rows, each with a `monster_id` resolving to the
      monster whose `game_key` equals the source `bossKey`
- [x] `(integration)` running the seeder twice leaves 96 rows and bumps `last_seen_snapshot_id`
      without changing `first_seen_snapshot_id`
- [x] `(integration)` seeding writes 4 `boss_summon` rows across the 3 bosses that declare summons,
      and re-running does not duplicate them
- [x] `(integration)` a source boss whose `bossKey` is absent from `monster` raises and aborts the
      run rather than inserting a partial row
- [x] `(unit)` the boss mapper maps a source entry to plain values without importing any Drizzle
      schema (gotcha #3)
- [x] `(unit)` the mapper carries `rarity` through for all three values and `summon_count` even when
      `summons` is absent
- [x] `(integration)` `boss_rarity` is declared once in `enums.schema.ts` with an explicit
      `enumName`, and the migration creates that Postgres type name (gotcha #2)

## References
- `data/bosses.json` — 96 entries, `{id, name, minLevel, bossKey, summons, summonCount, rarity,
  rarityDerived}`. `bossKey` is unique across all 96; `id` differs from it on 2, so `boss_key` is the
  natural key, never `id`.
- Rarity splits 78 `archfoe`, 14 `nemesis`, 4 `bane`. `rarityDerived` is true on 6 — the other 90
  state it outright. The flag is provenance and is not seeded.
- Only **3 of 96** bosses declare summons, 4 refs total; 93 have none. An empty list is normal, not
  an error.
- `min_level` runs 5 → 340.
- `packages/api/src/config/database/schemas/hunt.schema.ts` — the table shape to mirror, including
  the `first_seen`/`last_seen` provenance columns and the `onDelete` choice on the boss FK.
- `packages/api/src/config/database/seeders/reference/hunts.seeder.ts` — the upsert, the
  `monsterIdByGameKey` lookup and the wholesale child-table replace.
- `packages/api/src/config/database/seeders/reference/monster.mapper.ts` — the purity rule and its
  one sanctioned exception for `ELEMENT_VALUES`.
- `packages/api/src/config/database/seeders/static-data.seeder.ts` — seeder ordering and the
  no-barrels rule.
- `docs/gotchas.md` #2 — exposed enums need an explicit shared `enumName`.
- `docs/gotchas.md` #3 — mappers and domain objects never import Drizzle schemas.

## Implement with
`/api-feature`
