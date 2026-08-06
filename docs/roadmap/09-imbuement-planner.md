# 09 — Imbuement planner

**Depends on:** 02, 03, 06, 08, 23 · **Status:** not-started · **Estimate:** 7

## Context
- Imbuements are a recurring gold cost with a hard item constraint: each item has a fixed number of
  slots and accepts only certain categories, and some items accept none at all. The planner picks
  which imbuements to apply, at which tier, for a given target — and prices the decision, since
  Powerful costs 250,000 gold for 24 hours of hunt time. It is a separate screen from the gear
  planner but shares its solver.

## Technical Details:
- **Back-end** — constraint model: `item.imb.slots` caps the count, `item.imb.cats` restricts the
  set, one imbuement per item (no duplicates across slots of the same item).
- **Back-end** — **only the first active damage imbuement counts** — stacking Scorch and Frost on one
  weapon wastes a slot. This rule must live in the domain, not the UI.
- **Back-end** — tier selection is an economic decision: value per gold per hunt-hour, given
  Basic 7,500 / Intricate 60,000 / Powerful 250,000 and a 24h hunt-time duration.
- **Back-end** — protection imbuements are scored against the context's incoming damage mix; damage
  imbuements against the target's resistances (converting physical into an element the target is
  weak to).
- **Back-end** — shares the doc 08 solver: an item's slot capacity is part of the item's value, so
  the two searches are one search.
- **Database** — `imbuement(id, name, category, element, effect_key)` and
  `imbuement_tier(imbuement_id, tier, value, gold_cost)`, seeded in doc 02.
- **Database** — expiry tracking: `snapshot_imbuement.ms_remaining` from doc 03 drives a "what has
  lapsed" view.
- **Front-end** — imbuement panel: per equipped item, slots used/available, accepted categories,
  recommended imbuement + tier, and cost per hunt-hour.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — the imbuement effect table, now owned by doc 23 and a hard dependency of this item.

### Technical References:
- 18 imbuement categories observed in `items.json`: `mana leech` 465 · `life leech` 448 ·
  `critical hit` 367 · `elemental damage` 204 · six `elemental protection *` (143–163 each) ·
  six `skillboost *` (46–130 each) · `increase speed` 73.
- Slot capacity distribution: 1 slot 245 items · 2 slots 340 · 3 slots 128 — and **713 of 9,760
  items have any slots at all**.
- The trap, verified in-game: the druid's `springsprout rod` accepts **zero** imbuements, so a rod
  with slots can beat a higher-tier rod without them.
- `docs/knowledge-base/wiki/03-imbuements.md` values — Vampirism (life leech) 5/10/25%, Void (mana leech) 3/5/8%,
  Strike (crit damage) +5/15/40% **plus +5% crit chance at any tier**.
- Elemental damage imbuements convert 10/25/50% of a physical hit into that element: Scorch, Frost,
  Electrify, Venom, Reap.
- Elemental protection imbuements absorb 3/8/15%: Dragon Hide, Quara Scale, Cloud Fabric, Snake Skin.
- No materials, no failure chance — pay and it applies. Removal is free.
- Duration drains only while hunting; it pauses in town, offline and **in the arena**.
- `characters.list` reports applied imbuements but never slot capacity — capacity comes only from
  `items.json`.
- All 17 items across the party were unimbued at the last snapshot; the 42-minute baseline capture
  alone consumed 42 minutes of duration.

## Blockers:
- Doc 02 — the imbuement effect table must be extracted from `docs/knowledge-base/wiki/03` or the bundle and seeded.
- The multiplicative stacking rule for protections must be confirmed against a measured capture
  before protection recommendations are trusted.
