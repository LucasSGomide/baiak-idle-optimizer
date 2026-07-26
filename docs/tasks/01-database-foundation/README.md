# 01 — Database foundation

Tasks for [roadmap 01](../../roadmap/01-database-foundation.md).

Tasks 01–03 are a chain: the package, then the database and test harness, then the enums and
provenance every table depends on. Tasks 04–07 each depend only on 03 and are independent of one
another — they can be picked up in any order or in parallel. Each of them adds its schema modules to
`config/database/integration-test.harness.ts`, so expect that one file to be touched by all four.

No seeders, no domain objects, no mappers and no endpoints land in this item — schema and migrations
only. Data loading is roadmap 02.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-api-package-scaffold.md) | API package scaffold, config module and error/logging baseline | back-end | — | 0/5 | not-started |
| [02](02-postgres-and-drizzle-wiring.md) | Postgres compose, drizzle-kit and the integration test harness | back-end | 01 | 0/5 | not-started |
| [03](03-enums-and-provenance.md) | Shared pgEnums and the `game_snapshot` provenance table | back-end | 02 | 0/5 | not-started |
| [04](04-monster-and-hunt-tables.md) | Monster and hunt reference tables | back-end | 03 | 0/6 | not-started |
| [05](05-item-talent-spell-imbuement-tables.md) | Item, talent, spell and imbuement tables | back-end | 03 | 0/6 | not-started |
| [06](06-character-tables.md) | Character, snapshot and stat tables | back-end | 03 | 0/5 | not-started |
| [07](07-capture-and-event-tables.md) | Capture, wave and combat/cast event tables | back-end | 03 | 0/6 | not-started |
