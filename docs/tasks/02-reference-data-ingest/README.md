# 02 — Reference data ingest

Tasks for [roadmap 02](../../roadmap/02-reference-data-ingest.md).

Task 01 builds the `db:seed:reference` command and the `game_snapshot` row every seeder points at —
nothing else can land first. 02, 03, 05 and 06 each add one seeder to that pipeline; 04 needs
monsters to FK against, and 05 asserts loot coverage against them. All of them append to the
`seeders` list in `static-data.seeder.ts`, so expect that one file to be touched by every slice.

Roadmap 01 created the reference tables, so most slices here write migrations only for what it did
not cover: `vocation` and `rarity_attribute` (task 02) and the resist-conflict audit table
(task 03).

Two things are deliberately out of scope, both blocked upstream: **spells and imbuements** are not
extracted from the bundle yet (`wiki/07-magias.md` and `wiki/03-imbuements.md` are still prose), and
the **fetch step reads the committed `data/*.json`** rather than re-running extraction — whether
extraction stays in Python or is ported to TypeScript is unresolved. A third gap surfaced during
breakdown — `hunt.boss_monster_id` had no source — but closed before implementation: `data/hunts.json`
now carries `bossKey` on 42 of 60 hunts, and the seeder resolves and populates the column.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-seed-cli-and-game-snapshot.md) | `db:seed:reference` CLI and the game snapshot run | back-end | — | 6/6 | done |
| [02](02-vocation-and-rarity-attribute-tables.md) | `vocation` and `rarity_attribute` tables and seeder | back-end | 01 | 6/6 | done |
| [03](03-monsters-resists-and-loot.md) | Monsters, resistances and loot | back-end | 01 | 6/6 | done |
| [04](04-hunts-and-hunt-monsters.md) | Hunts and their spawn tables | back-end | 03 | 6/6 | done |
| [05](05-item-catalog.md) | Item catalog and flattened attributes | back-end | 01, 03 | 6/6 | done |
| [06](06-talent-nodes-and-effects.md) | Talent nodes and per-rank effects | back-end | 01 | 7/7 | done |
