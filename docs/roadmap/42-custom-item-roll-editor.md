# 42 — Custom item roll editor

**Depends on:** 41 · **Status:** not-started · **Estimate:** 6

## Context
- Doc 41 swaps whole catalog items at their base stats. The endgame is not the base item: per
  `docs/knowledge-base/wiki/01-tiers-raridade.md:6`, "higher tier = more special attributes… this is the heart of the
  end-game build", and `:177` argues a Rare rolling two relevant attributes beats an Epic rolling
  one. None of that is answerable without editing the roll.
- This is what makes the tab answer real questions: *is this drop an upgrade*, *which attribute do I
  feed gems into*, *is the forge attempt worth it*. Each is a hypothetical instance of a real item,
  not an invented one.
- The constraints are all published, so the editor enforces the game's rules rather than allowing
  impossible items that produce meaningless totals.

## Technical Details:
- **Front-end** — an item editor over a chosen catalog item: tier, upgrade level, up to `tier`
  rolled attributes each with a level, and up to `item.imb_slots` imbuements drawn from
  `item.imb_cats`. Every control is bounded by the catalog row, not free text.
- **Front-end** — the editor writes into the same build state doc 41 already sends to
  `POST /builds/evaluate`, so totals move on a roll change exactly as they do on an item swap. No new
  evaluation path.
- **Front-end** — a build's items are marked *owned* (copied from a snapshot) or *hypothetical*
  (edited or invented), and the marking is visible. A total mixing the two must not read as a
  measurement of your character.
- **Back-end** — validation lives server-side in doc 40's evaluate and save paths: attribute count
  ≤ tier, attribute level ≤ the tier's max, imbuement category ∈ `item.imb_cats`, imbuement count ≤
  `item.imb_slots`. Rejected, not clamped.
- **Back-end** — the tier table (`slots`, `max attribute level` per tier) is seeded reference data,
  not a constant in web. Adding a tier must never touch `packages/web`.
- **Back-end** — upgrade level applies to the item's base stat per `docs/knowledge-base/wiki/01-tiers-raridade.md:118`;
  the multiplier belongs beside the rarity rules in the domain.
- **Database** — none beyond doc 40; `saved_build_equipment` and its attr/imbuement children already
  hold everything an edited roll produces.
- **Seeders** — `reference/rarity-tiers.seeder.ts` for the tier → (slots, max level) table.

### Technical References:
- `docs/knowledge-base/wiki/01-tiers-raridade.md:12` — the tier table; `:21` "number of attributes = tier"; `:39` tier
  defines how many and the max level each reaches.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:93` — `value = bonus × level`, strictly linear, no diminishing returns,
  verified against the client bundle 2026-07-24.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:8` — ammo never carries tier or attributes and never enters the forge;
  the editor must not offer a roll on it.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:118` — upgrade gems raise the item's upgrade level, which boosts the
  base stat. Requires doc 40's `up_level` column.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:185` — 4–5 attribute slots come from bosses only; a Mythical
  hypothetical is a planning target, not a shopping list.
- `item.imb_slots` / `item.imb_cats` — 713 items carry them, and they are the join surface for doc
  23's seeded imbuement rows.
- `rarity_attribute` — 32 rows with `per_level` and `is_pct`, keyed on the game's numeric id.
- `packages/api/src/domain/value-object/build-code.vo.ts:103` — the reject-don't-clamp precedent.

## Blockers:
- **The forge success formula is in `docs/knowledge-base/wiki/01` but the editor does not model cost.** Showing that a
  Mythical roll would be strong says nothing about whether it is reachable; either cost lands here
  explicitly or the screen must not imply attainability.
- **Which attributes an item can roll is unknown.** `docs/knowledge-base/wiki/01-tiers-raridade.md:177` says "*which*
  attributes on a given item are not chooseable", but nothing in the repo records whether the pool
  is restricted per item or per slot. Until that is established the editor must offer all 32, which
  permits builds the game cannot produce.
- **Hypothetical rolls contaminate anything fitted on this data later.** Doc 14 fits models on
  `snapshot_stat`; if saved builds ever feed that path, the owned/hypothetical flag has to travel
  with them or it is label contamination of the kind doc 14 already warns about for timed events.
