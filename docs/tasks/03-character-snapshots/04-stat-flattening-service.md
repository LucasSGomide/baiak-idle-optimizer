# 04 — Stat flattening service

**Roadmap:** [03](../../roadmap/03-character-snapshots.md) · **Scope:** back-end · **Depends on:** 03

## Context
- The stat vector is the join between intent and outcome: the flat list of totals (`atkPct`,
  `critChance`, `holyDamage`…) both measured runs and planned builds reduce to. This slice derives
  it from a persisted snapshot into `snapshot_stat`, with every total explainable by `source`.

## Technical details
- **Back-end** — flattening service: sums talent `per_rank` effects × rank, rolled attributes
  (`per_level × level`), and item base stats into `snapshot_stat(snapshot_id, stat_key, value,
  source)` rows, `source` ∈ `talent | rarity_attr | item_base`.
- **Back-end** — `talent_node_effect.is_per_rank` decides multiplication: per-rank effects
  contribute `value × rank`, notables contribute once.
- **Back-end** — `absorb_all` / `dmg_all` mean all seven elements; the seeder stored them as one
  key, expansion into seven per-element rows happens **here** (recorded decision from roadmap 02
  task 06).
- **Back-end** — rolled equipment attributes use `rarity_attribute` per-level values, e.g.
  `Crit Chance 0.35%/level`, `Attack Speed 0.5%/level`, `Armor 1.0/level` (flat, not pct).
- **Back-end** — `source = imbuement` rows are **blocked**: imbuement effect values are not yet
  seeded (roadmap 02 gap). The service skips imbuements without failing; the source value stays in
  the vocabulary for when they land.
- **Back-end** — flattening runs inside the task-03 snapshot use case as a service (a use case
  never imports another use case — non-negotiable 2). Re-flattening a snapshot replaces its rows;
  `snapshot_stat` has a unique key on `(snapshot_id, stat_key, source)`.
- **Back-end** — pure computation over domain objects; no Drizzle imports in the service
  (gotcha #3).

## Acceptance criteria
- [x] `(unit)` a per-rank talent effect contributes `value × rank`; a notable effect contributes
      its value once
- [x] `(unit)` `absorb_all` expands into seven per-element stat rows, `dmg_all` likewise
- [x] `(unit)` a rolled equipment attribute contributes `per_level × level` with
      `source = rarity_attr`
- [x] `(unit)` item base stats contribute with `source = item_base`
- [x] `(unit)` a snapshot with imbuements produces no `source = imbuement` rows and does not fail
- [x] `(unit)` the same `stat_key` from two sources stays two rows — totals remain explainable
- [x] `(integration)` flattening a persisted snapshot writes `snapshot_stat` rows, and re-running
      replaces them instead of duplicating
- [x] `(integration)` the snapshot use case run flattens each newly inserted snapshot

## References
- `packages/api/src/config/database/schemas/character.schema.ts` — `snapshot_stat` and its unique
  key.
- `docs/tasks/02-reference-data-ingest/06-talent-nodes-and-effects.md` — `is_per_rank` semantics,
  `absorb_all`/`dmg_all` stored unexpanded.
- Rarity attribute table: 32 entries with per-level values (`wiki/`, seeded in roadmap 02).
- Vocation HP/mana per level: `knight (15,5) paladin (10,15) sorcerer (5,30) druid (5,30)
  monk (13,8)` — used to detect the gear/tree contribution above the formula base.
- `docs/gotchas.md` #3 (domain ≠ schema), #4 (use case isolation).

## Implement with
`/api-feature`, tests via `/api-test`
