# 06 — Talent nodes and per-rank effects

**Roadmap:** [02](../../roadmap/02-reference-data-ingest.md) · **Scope:** back-end · **Depends on:** 01

## Context
- ~400 nodes across five vocations, today readable only by the build skill's JSON. The talent
  planner (roadmap 10) and the stat flattening service (roadmap 03) both read `talent_node_effect`
  directly, so the per-rank / flat distinction has to be recorded at ingest, not inferred later.

## Technical details
- **Database** — populate `talent_node` (~400 across five vocations) and `talent_node_effect` from
  `.claude/skills/tibia-idle-build/scripts/nodes.json`. Tables already exist; upsert by `game_key`
  (`k_fury`).
- **Back-end** — `nodes.json` is keyed by vocation letter `K P S D M`, each with
  `{ name, full_tree_cost, nodes }`. That mapping onto the `Vocation` enum happens **at ingest,
  never in the schema**: `K`→knight, `P`→paladin, `S`→sorcerer, `D`→druid, `M`→monk.
- **Back-end** — per node the source gives `{ name, tier, col, kind, cost, max, req, per_rank }`.
  `max` maps to `max_rank`, `req` to the `requires` text array. `requires` holds sibling node game
  keys rather than FKs — a tree loads as one batch and a self-referencing FK would force a two-pass
  insert for no query benefit.
- **Database** — one `talent_node_effect` row per `per_rank` entry. `is_per_rank` records whether
  the value multiplies by rank (`kind: small`) or applies once (`kind: notable`); the flattening
  service in roadmap 03 reads exactly this.
- **Back-end** — `absorb_all` and `dmg_all` mean all seven elements. Store them as the single
  source key they are; expanding them is the flattening service's job, not the seeder's.
- **Back-end** — the talent cost formula (smalls `cost × rank × (rank+1) / 2`, notables flat `cost`)
  is **not** materialised here. `cost` and `kind` are stored; the formula belongs to the planner.
- **Seeders** — `config/database/seeders/reference/talent-nodes.seeder.ts`, appended explicitly to
  the `seeders` list — barrels are banned.
- **Back-end** — `first_seen_snapshot_id` on insert only, `last_seen_snapshot_id` on every run.

## Acceptance criteria
- [x] `(integration)` seeding inserts every node of all five trees, each with the vocation its
      source letter maps to, and re-running leaves the count unchanged
- [x] `(integration)` `k_fury` reads back as knight, tier 0, col 1, kind `small`, cost 1,
      `max_rank` 10, empty `requires`, with one `atkPct` effect of 1.5 flagged `is_per_rank` true
- [x] `(integration)` a node with `req` reads back its prerequisites as sibling game keys in the
      `requires` array
- [x] `(integration)` a notable's effects are stored with `is_per_rank` false
- [x] `(integration)` a node carrying `absorb_all` stores that single effect key, not seven
      per-element rows
- [x] `(unit)` the vocation-letter mapping is exhaustive over `K P S D M` and rejects an unknown
      letter
- [x] `(unit)` the mapper builds the domain node from a parsed `nodes.json` entry without importing
      the Drizzle schema (gotcha #3)

## References
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — `per_rank` effects, `notable` vs small,
  `absorb_all` / `dmg_all` meaning all seven elements.
- `scripts/extract_trees.py` — all five trees; re-extraction reproduced the hand-built Paladin and
  Druid data with 0 semantic differences across 80 nodes.
- Talent cost formula: smalls `cost × rank × (rank+1) / 2`, notables flat `cost` — recorded here for
  the planner, not implemented in this slice.
- `wiki/05-arvore-de-talentos.md`, `wiki/06-arvores-knight-sorcerer-monk.md`.
- `packages/api/src/config/database/schemas/talent-node.schema.ts`.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).

## Implement with
`/api-feature`, tests via `/api-test`
