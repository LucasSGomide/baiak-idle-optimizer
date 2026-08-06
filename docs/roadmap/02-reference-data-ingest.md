# 02 — Reference data ingest

**Depends on:** 01 · **Status:** done · **Estimate:** 9

## Context
- Game facts are extracted today by three Python scripts writing JSON that nothing reads
  programmatically. This feature turns `data/*.json` and `nodes.json` into seeded database rows, and
  records which bundle build they came from. Reference data is upsert-only: one current version,
  with `game_snapshot` carrying the provenance so captures can be judged against the server state
  that was live when they were taken.

## Technical Details:
- **Back-end** — CLI command `db:seed:reference` under `entry-point/cli/`, idempotent, safe to
  re-run after every game deploy.
- **Back-end** — a fetch step that re-runs bundle extraction, or reads the committed `data/*.json`;
  both paths produce the same seeder input.
- **Database** — populate `monster` (276), `monster_resist` (7 rows each), `monster_loot` (1,235
  distinct item refs), `hunt` (60), `hunt_monster`, `item` (9,760), `talent_node` (~400 across five
  vocations), `talent_node_effect`.
- **Database** — `item` keeps the full extracted shape: `slot`, `vocs`, `level`, `atk`, `def`,
  `wt`, `absorb`, `skills`, `imb {slots, cats}`, `augments`, `elementalBond`, `twoHanded`, `range`,
  `ammoType`, `manaShot`, `hitChance`, `reflect`, `cleave`, `moveSpeed`.
- **Database** — one `game_snapshot` row per ingest run: bundle URL, sha256, `monster_mult`,
  `active_events`, `fetched_at`. Reference rows carry `first_seen_snapshot_id` /
  `last_seen_snapshot_id` so a removed item is detectable without versioning every table.
- **Database** — resolve the `BASE` vs `OVERRIDE` resistance conflict as `OVERRIDE` (already settled
  empirically); keep `resist-table-conflicts.json` as a seeded audit table.
- **Seeders** — `reference/monsters.seeder.ts`, `hunts.seeder.ts`, `items.seeder.ts`,
  `talent-nodes.seeder.ts`, `server-config.seeder.ts`.
- **Dependencies** — none beyond doc 01.
- **Front-end** — none.
- **Back-end** — the 32 rarity attributes and vocation HP/mana-per-level move out of the Python
  reference script into seeded tables (`rarity_attribute`, `vocation`).
- **Back-end** — spells and imbuements are *not* in the bundle extraction yet; see blockers.

### Technical References:
- `scripts/extract_catalog.py` — locates tables by code shape, never by variable name or offset.
- `scripts/extract_trees.py` — all five trees; re-extraction reproduced the hand-built Paladin and
  Druid data with 0 semantic differences across 80 nodes.
- `scripts/fetch_server_config.py` — `adminConfig.monsterMult`, `adminConfig.events`.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — `per_rank` effects, `notable` vs small,
  `absorb_all` / `dmg_all` meaning all seven elements.
- Talent cost formula: smalls `cost × rank × (rank+1) / 2`, notables flat `cost`.
- `docs/knowledge-base/wiki/03-imbuements.md` — imbuement tiers and values, still prose-only.
- `docs/knowledge-base/wiki/07-magias.md` — spells, still prose-only.
- `docs/knowledge-base/wiki/01-tiers-raridade.md` — tier names and the forge success formula.
- Rarity attributes: 32 entries, `(name, perLevel, isPct)`, seeded from
  `packages/api/src/config/database/seeders/reference/server-config.seeder.ts`.
- `items.json` loot coverage is now 1,235/1,235 — the catalog gap is closed.

## Blockers:
- **Spells are not extracted.** `docs/knowledge-base/wiki/07-magias.md` is prose; rotation analysis (doc 07) needs
  `spell` rows keyed by the exact `words` string that `fx.cd` emits (`exori dir san`).
  **Now owned by [doc 22](22-seed-spells.md)** — split out so doc 07 has a dependency rather than a
  footnote.
- **Imbuements are not extracted.** `docs/knowledge-base/wiki/03-imbuements.md` is prose; the imbuement planner (doc 09)
  needs `(imbuement, tier) → effect` rows joinable to `item.imb.cats`.
  **Now owned by [doc 23](23-seed-imbuements.md)**, for the same reason.
- Decide whether extraction stays in Python or is ported to TypeScript; the bundle is JS, which
  favours TS, but the Python works today.
