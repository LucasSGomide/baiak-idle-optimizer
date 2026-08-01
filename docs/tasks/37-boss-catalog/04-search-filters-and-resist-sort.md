# 04 — Search, filters, resist sort and level cap

**Roadmap:** [37](../../roadmap/37-boss-catalog.md) · **Scope:** front-end · **Depends on:** 03

## Context
- Task 03 renders all 96 bosses in level order. This slice makes the list answerable: find a boss by
  name or by something it drops, narrow by what it hits with, and order by how soft it is to a given
  element.
- **Resistance is a sort, not a filter.** 61 of 96 bosses declare no negative resist, so a "weak to
  ice" filter would match 35 and read as broken. Ordering by resist value keeps every boss visible
  and still answers "who is softest to ice".
- Sorting by resist throws away level order, which is why a `level ≤ N` cap exists. Without it a
  level-340 boss floats above everything reachable.
- Everything runs in memory over the 96 already loaded — no refetch, no debounce, instant response
  per keystroke. Filtering and sorting are not rule-shaped calculation, so non-negotiable 9 is not in
  play.

## Technical details
- **Front-end** — a search input matching a **substring**, case-insensitively, against the boss name
  and against every `item_key` in its full loot list — not just the 3–4 drops the card shows. "gold
  token" matches a boss that drops it even when the card does not display it.
- **Front-end** — a filters dropdown with a `deals` element group. It stays categorical: a boss
  either has an ability of that element or it does not. Selecting several elements matches a boss
  that deals **any** of them.
- **Front-end** — an element sort: picking an element reorders the list by that boss's
  `monster_resist` value against it, least resistant first, with a direction toggle for
  most-resistant first. Tiebreak is `min_level asc`. It **only sorts** — nothing is removed from the
  list.
- **Front-end** — the sorted element is highlighted within the card's resist row, so the value being
  ordered on is visible on each card.
- **Front-end** — a `level ≤ N` cap, independent of the sort. It does **not** read the party's
  level, so this screen keeps no dependency on roadmap 03 and no loading state.
- **Front-end** — clearing the element sort returns the list to `min_level asc, name asc` from task
  03.
- **Front-end** — the empty result of a search or filter is a stated empty state, never a blank grid.

## Acceptance criteria
- [ ] `(integration)` typing a partial boss name filters the grid to matching bosses, case
      insensitively
- [ ] `(integration)` typing a partial item name matches a boss whose full loot list contains it
      even when that item is not among the drops shown on the card
- [ ] `(integration)` selecting a `deals` element narrows the grid to bosses with an ability of that
      element; selecting two matches bosses dealing either
- [ ] `(integration)` picking an element to sort by reorders the grid by that element's resist value
      ascending and leaves the boss count unchanged
- [ ] `(integration)` a boss whose resist against the sorted element is 0 or positive still appears,
      ordered after the negative ones
- [ ] `(integration)` the direction toggle reverses the order, and the sorted element is highlighted
      in each card's resist row
- [ ] `(integration)` the level cap removes bosses above it and applies together with an active
      element sort
- [ ] `(integration)` clearing the element sort restores `min_level asc, name asc`
- [ ] `(integration)` a search matching nothing renders an empty state rather than a blank grid

## References
- **61 of 96 bosses declare no negative resist** — the whole reason resistance is a sort rather than
  a filter. A `weak to` filter would match 35.
- Weakness spread across the 96: fire 17, energy 13, ice 8, holy 6, earth 5, physical 3, death 2.
- Dealt elements: death 113, physical 77, fire 60, energy 44, earth 35, ice 21, holy 10. `healing` is
  already excluded by task 02 and never appears as a filter option. 1 boss declares no abilities and
  matches no `deals` filter.
- `min_level` runs 5 → 340, which is the range the cap covers.
- Loot search runs over the full list the endpoint returns — mean 26 entries per boss, max 65, 2,498
  rows total. Searching by an item's *attributes* (slots, imbuements) is a different, server-side
  query and belongs to roadmap 11, not here.
- `packages/web/src/features/features-structure.architecture.test.ts` — the closed subfolder list;
  filter state and derivations belong in `hooks` or `utils`.
- `docs/architecture-web.md` — feature layout and state conventions.
- `CLAUDE.md` non-negotiable 9 — the front-end is dumb. Substring matching, set membership and
  ordering are not rule-shaped calculation; anything that starts scoring bosses is.

## Implement with
`/web-feature`
