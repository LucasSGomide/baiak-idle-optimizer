# 23 — Seed imbuements

**Depends on:** — · **Status:** not-started · **Estimate:** 5

## Context
- The second of doc 02's two open blockers: **imbuements are not extracted.** `wiki/03-imbuements.md`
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
- `wiki/03-imbuements.md` — imbuement tiers and values, still prose-only.
- `items.json` field coverage: `imb` 713 items carry `{slots, cats}`. That is the join surface.
- `packages/api/src/domain/value-object/imbuement-tier.enum.ts` — a tier enum already exists in the
  domain; the seeded rows must agree with it, and it already has an `enumName` obligation
  (gotcha #2).
- `wiki/01-tiers-raridade.md` — tier names and the forge success formula; imbuement tiers and rarity
  tiers are different ladders and must not be conflated.
- Protection sources stack **multiplicatively** (`wiki/01`) — relevant to how an absorb-type imbuement
  effect is stored and later combined.
- `packages/api/src/config/database/seeders/reference/` — the existing seeders and the shape to follow.
- `docs/roadmap/09-imbuement-planner.md` — the consumer this unblocks.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.** It was split out of doc
  02's blocker list from a working session, not stress-tested on its own.
- Whether imbuement effects are extractable from the bundle is **unconfirmed**, same as doc 22. The
  fallback is hand-transcribing `wiki/03-imbuements.md`.
- Whether `imbuement_tier` needs cost/materials at all, or only the effect. Doc 09 will want the cost
  to rank what is worth applying; doc 08 only needs the effect.

## Blockers:
- Extraction feasibility is unverified (see Open questions). Confirm the bundle exposes imbuement
  effects before breaking this down.
