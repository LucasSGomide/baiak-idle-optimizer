# 03 — Character snapshots and stat flattening

**Depends on:** 01, 02 · **Status:** done · **Estimate:** 9

## Context
- `characters/*.md` only ever holds *now*: respec once and every past capture loses the state that
  explains it. This feature stores immutable snapshots of level, skills, talent ranks, equipment,
  rolled attributes and imbuements, and flattens each into a **stat vector** — the flat list of
  totals (`atkPct`, `critChance`, `holyDamage`…) that both measured runs and planned builds reduce
  to. That vector is the join between intent and outcome; no build identity is needed.

## Technical Details:
- **Back-end** — tRPC client for `characters.list`, token from config, read-only (ground rule 6).
- **Back-end** — CLI command `character:snapshot`; also invoked automatically at capture start and
  end by doc 04.
- **Back-end** — flattening service: sums talent `per_rank` effects × rank, rolled attributes
  (`per_level × level`), imbuement effects and item base stats into `snapshot_stat` rows.
- **Database** — `character` (game id, name, vocation) and `character_snapshot` (immutable:
  taken_at, level, skills, `build_hash`, `volatile` jsonb).
- **Database** — `snapshot_talent(snapshot_id, node_id, rank)`,
  `snapshot_equipment(snapshot_id, slot, item_id, tier)`,
  `snapshot_equipment_attr(…, rarity_attribute_id, level)`,
  `snapshot_imbuement(…, imbuement_id, tier, ms_remaining)`.
- **Database** — `snapshot_stat(snapshot_id, stat_key, value, source)` where `source` ∈
  `talent | rarity_attr | imbuement | item_base`, so a total can always be explained.
- **Database** — volatile fields (`exp`, `gold`, `stamina`, imbuement `ms`) live outside the
  `build_hash` so repeat snapshots of an unchanged build dedupe instead of piling up.
- **Front-end** — read-only character state panel, shown inline where a decision needs it.
- **Dependencies** — none beyond doc 01; plain `fetch` against the tRPC endpoint.
- **Seeders** — none; snapshots are captured, not seeded.

### Technical References:
- `packages/api/src/entry-point/cli/snapshot-characters.cli.ts` — what shipped, including the tRPC
  batch envelope unwrap and the 401 handling. It replaced a Python reference implementation that has
  since been deleted.
- `docs/knowledge-base/wiki/09-api-trpc.md` — API surface; `characters.list` returns tree ranks, equipment with
  tiers/attributes/imbuements, skills, Helper config, rotation, prey, bestiary.
- Imbuements come back as `{id, tier, ms}` — **milliseconds of hunt time remaining**, decaying only
  while hunting (`docs/knowledge-base/wiki/03-imbuements.md`).
- `characters.list` does **not** report imbuement slot *capacity*; only `items.json` `imb.slots`
  does. An empty array means "none applied", never "none possible".
- Rarity attribute table: 32 entries with per-level values, e.g. `Crit Chance 0.35%/level`,
  `Attack Speed 0.5%/level`, `Armor 1.0/level` (flat, not pct).
- Vocation HP/mana per level: `knight (15,5) paladin (10,15) sorcerer (5,30) druid (5,30)
  monk (13,8)` — used to detect the gear/tree contribution above the formula base.
- Cloudflare 403s a default user agent; a browser UA header is required.
- `build_hash` = sha256 over canonical `(vocation, sorted node ranks, equipment item+tier+attrs,
  imbuement ids+tiers)`.

## Blockers:
- `BAIAK_TOKEN` handling: the server holds it, it is never shipped to the browser.
- Imbuement effect values are not yet seeded (doc 02 blocker) — until then `snapshot_stat` rows with
  `source = imbuement` cannot be produced.

## As built
Delivered; the task breakdown has been removed. Two decisions the code carries that the plan above
does not:

- `snapshot_imbuement` FKs into `imbuement`, which still has no seeder (doc 02 blocker). The
  repository **get-or-creates** name+tier imbuement rows with null effect values for imbuements
  observed on a character — the FK stays honest without inventing effect data.
- On the dedupe path, `captured_at` is refreshed along with `volatile`, so a row reads as "this
  build, last verified then" rather than "this build, first seen then".
