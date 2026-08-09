# 02 — URL-backed `BossQuery` on `/bosses`

**Roadmap:** [56](../../roadmap/56-boss-filter-drawer-and-paging.md) · **Scope:** front-end · **Depends on:** —

## Context
- Filter state is component state today, so a refresh loses it and "level 200–300 druid rods" is not
  a link. `/captures` already solved this with `validateSearch` (`app.router.ts:38`).
- This lands first because the drawer (03) needs somewhere to commit an applied query to. On its
  own it changes no control and adds no filter — the existing row keeps working and now survives a
  refresh, which is the shippable slice.
- Only the four controls that exist today move into the URL. `classes`, `itemTypes` and the level
  bounds arrive with the slices that render them.

## Technical details
- **Front-end** — new `bosses-search.util.ts` mirroring `captures-search.util.ts`, wired through
  `validateSearch` on `/bosses`. Same shape as the precedent: every key optional, a default is
  **omitted** rather than written down, junk is dropped rather than rejected.
- **Front-end** — the four keys that exist today: `search`, `deals`, `sortElements`, `isDescending`.
  `deals` and `sortElements` serialise as repeated params and drop unknown element names.
- **Front-end** — `deals`, `sortElements` and `isDescending` stay on the page exactly as they render
  today (`boss-filters.component.tsx:39,57`) — out of scope for the drawer, they only change where
  their state lives. `search` also stays on the page and stays instant.
- **Front-end** — `BossGrid` (`bosses.page.tsx:45`) owns the query today; it now reads the route
  search and writes it back with `navigate`, instead of holding `useState`.

## Acceptance criteria
- [x] `(unit)` `parseBossesSearch` turns a URL carrying `search`, `deals`, `sortElements` and
      `isDescending` into the matching `BossQuery`
- [x] `(unit)` an unknown element name in `deals` or `sortElements` is dropped rather than making
      the whole search invalid, and an empty result omits the key entirely
- [x] `(unit)` writing a query back omits every default, so an unfiltered `/bosses` stays a bare URL
- [x] `(integration)` `/bosses?search=rod&deals=fire` renders the grid already filtered on first
      paint, with the controls showing those values
- [x] `(integration)` changing a control updates the URL, and a reload restores the same grid

## References
- `packages/web/src/features/capture/utils/captures-search.util.ts` — the parse/serialise precedent
  to mirror, including the omit-the-default rule.
- `packages/web/src/app/app.router.ts:38` — `validateSearch` wiring on `/captures`.
- `packages/web/src/features/boss/utils/boss-filter.util.ts` — `BossQuery` and `EMPTY_QUERY`.
- `packages/web/src/features/boss/pages/bosses.page.tsx:45` — `BossGrid`, which owns the query.
- `packages/web/src/features/boss/components/boss-filters.component.tsx:39,57` — the controls that
  keep rendering where they are.
- [docs/architecture-web.md](../../architecture-web.md), [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
