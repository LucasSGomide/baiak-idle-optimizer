# 02 — `vocation` and `rarity_attribute` tables and seeder

**Roadmap:** [02](../../roadmap/02-reference-data-ingest.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The 32 rarity attributes and the vocation HP/mana-per-level gains live in a Python dict inside
  `fetch_characters.py`, where no API code can read them. Both are small, closed, hand-maintained
  sets — the two tables roadmap 01 did not create — so they ship together as the first seeder.

## Technical details
- **Database** — new schema module `config/database/schemas/vocation.schema.ts`: `vocation`, keyed
  by the `Vocation` pgEnum (unique), with `hp_per_level` and `mana_per_level`. Values from
  `wiki/04-vocacoes.md`: knight `(15, 5)`, paladin `(10, 15)`, sorcerer `(5, 30)`,
  druid `(5, 30)`, monk `(13, 8)`.
- **Database** — new schema module `config/database/schemas/rarity-attribute.schema.ts`:
  `rarity_attribute` with the game's numeric attribute id as the natural key (unique), plus `name`,
  `per_level` (`doublePrecision`) and `is_pct`. 32 rows, from the `ATTRS` dict.
- **Database** — both carry `first_seen_snapshot_id` / `last_seen_snapshot_id` like every other
  reference table, upserted on the natural key.
- **Database** — reuse the existing `vocationEnum`; do not declare a second enum. Every exposed
  enum has one explicit `enumName` shared across all usages (gotcha #2).
- **Seeders** — `config/database/seeders/reference/server-config.seeder.ts`, appended explicitly to
  the `seeders` list — barrels are banned.
- **Back-end** — register both schema modules in `database.schema.ts` and in
  `config/database/integration-test.harness.ts`.
- **Back-end** — these two sets are hand-transcribed constants in the seeder, not parsed from
  `data/*.json`; there is no extracted source for them yet. Keep the `ATTRS` id as the key so a
  character snapshot's numeric attribute ids join directly.

## Acceptance criteria
- [x] `(integration)` the migration creates `vocation` and `rarity_attribute` with unique
      constraints on their natural keys
- [x] `(integration)` seeding inserts exactly 5 `vocation` rows and 32 `rarity_attribute` rows
- [x] `(integration)` re-running the seeder leaves the same row counts and advances
      `last_seen_snapshot_id` to the new snapshot while `first_seen_snapshot_id` is unchanged
- [x] `(integration)` `rarity_attribute` id 5 reads back as `Crit Chance`, `per_level` 0.35,
      `is_pct` true, and id 2 as `Defense`, 2.0, `is_pct` false
- [x] `(integration)` `vocation` knight reads back `hp_per_level` 15 and `mana_per_level` 5
- [x] `(unit)` no file under `domain/` imports either schema module (gotcha #3)

## References
- `.claude/skills/character-snapshot/scripts/fetch_characters.py` — the `ATTRS` dict (32 entries,
  `(name, per_level, is_pct)`) and `VOC_GAINS`.
- `wiki/04-vocacoes.md` — HP / mana per level.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `docs/naming.md` — schema and seeder file naming.
- `packages/api/src/config/database/schemas/enums.schema.ts` — the existing `vocationEnum`.

## Implement with
`/api-feature`, tests via `/api-test`
