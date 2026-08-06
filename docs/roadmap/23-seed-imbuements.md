# 23 — Seed imbuements

**Depends on:** — · **Status:** done · **Estimate:** 5

## Context
- The second of doc 02's two open blockers: **imbuements are not extracted.** `docs/knowledge-base/wiki/03-imbuements.md`
  is prose, and no table maps an imbuement and tier to its effect.
- The item catalog already carries the other half. `items.json` gives 713 items an `imb {slots,
  cats}` — how many imbuements an item accepts and which categories it accepts — so the missing piece
  is purely `(imbuement, tier) → effect`, joinable to `item.imb.cats`.
- This blocks doc 09 (imbuement planner) outright, and the imbuement section of the AI build
  suggester behind it. Doc 08's gear scoring is also degraded: its imbuement term is missing until
  these rows exist.
- Split out of doc 02 for the same reason as doc 22 — one piece of work unblocks three consumers.

## Technical Details:
- **Database** — `imbuement(key, name, category)` and `imbuement_tier(imbuement_id, tier, effect,
  value, cost)`, with `category` the join target for `item.imb.cats`.
- **Database** — `first_seen_snapshot_id` / `last_seen_snapshot_id`, matching every other reference
  table.
- **Back-end** — extraction follows doc 02's existing path: re-run bundle extraction or read
  committed `data/*.json`, both producing the same seeder input.
- **Back-end** — the category strings must match `item.imb.cats` exactly, or the join silently
  returns nothing and every item looks un-imbuable.
- **Seeders** — `reference/imbuements.seeder.ts`, idempotent, wired into `db:seed:reference`.
- **Dependencies** — none.
- **Front-end** — none.

### Technical References:
- `docs/knowledge-base/wiki/03-imbuements.md` — imbuement tiers and values, still prose-only.
- `items.json` field coverage: `imb` 713 items carry `{slots, cats}`. That is the join surface.
- `packages/api/src/domain/value-object/imbuement-tier.enum.ts` — a tier enum already exists in the
  domain; the seeded rows must agree with it, and it already has an `enumName` obligation
  (gotcha #2).
- `docs/knowledge-base/wiki/01-tiers-raridade.md` — tier names and the forge success formula; imbuement tiers and rarity
  tiers are different ladders and must not be conflated.
- Protection sources stack **multiplicatively** (`docs/knowledge-base/wiki/01`) — relevant to how an absorb-type imbuement
  effect is stored and later combined.
- `packages/api/src/config/database/seeders/reference/` — the existing seeders and the shape to follow.
- `docs/roadmap/09-imbuement-planner.md` — the consumer this unblocks.

## Resolved at breakdown (2026-08-03):
- **Bundle extraction is not needed and is not attempted.** `docs/knowledge-base/wiki/03-imbuements.md` already carries
  the complete table — 22 imbuements × 3 tiers with effect, value and gold cost — so the fallback
  *is* the plan: transcribe into `data/imbuements.json`, on the same committed-JSON path the other
  six reference sources take. This closes the extraction-feasibility blocker.
- **The two-table plan is superseded.** `imbuement.schema.ts` already exists as a single flat table,
  one row per (imbuement, tier), `game_key` unique. A separate `imbuement_tier` buys nothing when
  the ladder is three fixed rows, so the work is tightening nullability and seeding, not creating.
- **Cost is kept.** Tier costs are uniform across every imbuement (7,500 / 60,000 / 250,000), so
  storing them costs nothing and doc 09 gets what it needs to rank.
- **The join surface checks out.** `items.json` has exactly 18 distinct `imb.cats` strings and the 22
  imbuements cover all 18 — five elemental-damage imbuements share one category, the six protections
  map to `elemental protection <element>`. Asserted by test, since a mismatch fails silently.
- **`Strike` has two effects.** Per-tier crit damage *plus* a flat +5% crit chance at every tier. One
  row cannot hold both with a single `effect_key`/`value`, so nullable `bonus_effect_key` /
  `bonus_value` columns are added, used by that one imbuement.
- The pre-breakdown note to grill this with `/roadmap-plan-item` is discharged: the three open
  questions it was written for are answered above.

## As built

- **The extraction blocker was resolved backwards: the bundle *does* carry the imbuement table.**
  The breakdown concluded no bundle extraction was possible and planned a transcription of
  `docs/knowledge-base/wiki/03-imbuements.md`. There is a 22-row array — `{key, name, cat, kind, values, element?,
  skill?}` — beside the tier costs and the flat crit-chance bonus. Every value matches the wiki, so
  the wiki was right; it just is not what re-extracts on a game deploy.
- **That mattered, because the natural key is the game's `key` and nothing else.** The character API
  reports an applied imbuement's id as exactly that key, and `toImbuementGameKey` has always built
  `<id>:<tier>` from it. The planned `<category>:<tier>` would have seeded 66 rows that no observed
  imbuement could ever join — and the keys are not sluggable from the display name either
  (`dragonhide`, `quarascale`).
- **`game_id` had to join `game_key`.** They are different: one identifies the row, the other the
  imbuement across all three tiers. The read path served `imbuementGameId` from `imbuement.name`,
  correct only while `name` held the game's id rather than `Dragon Hide`.
- **Tightening the columns broke a live write path.** `resolveImbuementIds` get-or-created a
  name+tier row with null effect values for every imbuement it observed; with the columns `NOT NULL`
  that fails outright. It is a pure lookup now, and three integration suites had to stop deleting
  the `imbuement` table between tests — those rows are seeded reference data, not leftovers.
- **A migration over a populated database needs a backfill.** Any database that has taken a
  character snapshot already holds those get-or-created rows, and `snapshot_imbuement` references
  them, so they are filled in place rather than dropped.
- **`convert_<element>` is a new effect key with no consumer.** An elemental damage imbuement
  converts a slice of the basic hit rather than adding damage, so `dmg_<element>` would let
  `weightFor` price a conversion as a gain. It scores 0 today — **docs 08 and 09 must add the rule.**
- **`duration_ms` is the one field the bundle does not carry.** The server reports `msRemaining` per
  applied imbuement; the 24h of hunt time comes from the wiki.
