# 03 — Boss catalog screen: grid, cards and nav

**Roadmap:** [37](../../roadmap/37-boss-catalog.md) · **Scope:** front-end · **Depends on:** 02

## Context
- "Which boss can I fight, and what does it drop" has no answer in the app today. This slice is the
  answer in its plainest form: all 96 bosses as cards, in level order.
- It ships without a single control. A level-ordered grid of 96 cards is useful on its own, and
  every filter and sort in task 04 layers on top without changing the card.
- The card carries the full seven-element resist row rather than a "weaknesses" line, because 61 of
  96 bosses declare no negative resist — a weaknesses line would be blank on most cards. The same
  row shape reads correctly whether values are negative, zero or positive.
- Formatting and trivial reduces only. The effective-HP multiplication already happened in the API
  (non-negotiable 9).

## Technical details
- **Front-end** — a `boss` feature folder under `packages/web/src/features/`, using only the
  allowed subfolders (`pages`, `components`, `utils`, `types`, `mocks`, `hooks`) — enforced by
  `features-structure.architecture.test.ts`.
- **Front-end** — the page fetches the whole catalog once through the generated client via Tanstack
  Query. Never hand-write the client; it comes from `packages/web/src/api/generated`.
- **Front-end** — two-column card grid, sorted `min_level asc, name asc`.
- **Front-end** — each card shows: name, min level, rarity badge, effective HP, exp, damage range,
  the seven-element resist row, and the dealt elements.
- **Front-end** — effective HP is labelled so its provenance is visible; it is a derived figure
  resting on one bosstiary reading, not a value the game states.
- **Front-end** — summons render only on the 3 bosses that declare any. On the other 93 the row is
  **absent**, not an empty label. Same for the 1 boss with no abilities.
- **Front-end** — the rarest 3–4 drops per card come from the head of the API's already-ordered loot
  list, with a show-all expand revealing the full table. The web does no reordering.
- **Front-end** — a nav entry and a route in `app.router.ts`. `navigation.architecture.test.ts`
  asserts every screen is reachable from the nav, so a route without a nav link fails the gate.

## Acceptance criteria
- [x] `(integration)` the page renders one card per boss returned by the mocked endpoint, ordered by
      min level ascending with name as the tiebreak
- [x] `(integration)` a card shows name, min level, rarity, effective HP, exp, damage range, the
      seven resist values and the dealt elements
- [x] `(integration)` a boss with no summons renders no summons row at all, while one with summons
      renders them
- [x] `(integration)` a card shows the first 3–4 entries of the loot list in the order the API
      returned them, without re-sorting
- [x] `(integration)` the show-all control expands a card to the full loot table and collapses back
- [x] `(integration)` the boss route is reachable from the nav, satisfying
      `navigation.architecture.test.ts`
- [x] `(unit)` the feature folder contains only the subfolders
      `features-structure.architecture.test.ts` allows
- [x] `(integration)` the card labels effective HP as derived rather than presenting it as a value
      the game states

## References
- 61 of 96 bosses declare no negative resist — the reason the card carries a full resist row rather
  than a weaknesses line. 1 boss declares no abilities.
- Only 3 of 96 declare summons, 4 refs total.
- Loot: mean 26 entries per boss, max 65 — the expand is what keeps card height sane.
- Rarest-by-chance surfaces the right things, which is why the head of the list is what the card
  shows: the falcon set on Oberon, `arcane dragon robe` on Dragon Pack, `spiritual horseshoe` on
  Bakragore.
- Effective HP is `base × 4.5`, computed by task 02. Oberon reads 270,000, matching the bosstiary.
  See 37's Blockers: the factor rests on one data point.
- `packages/web/src/features/planner/pages/talent-planner.page.tsx` and its
  `.integration.test.tsx` — page layout, query usage and the MSW integration tier.
- `packages/web/src/features/features-structure.architecture.test.ts` — the closed subfolder list.
- `packages/web/src/app/app.router.ts` and `packages/web/src/app/navigation.architecture.test.ts` —
  route registration and the reachability assertion added in `a65afe7`.
- `docs/architecture-web.md` — feature layout, query conventions and the generated-client rule.
- `docs/naming.md` — the file-suffix list is closed (non-negotiable 8).

## Implement with
`/web-feature`
