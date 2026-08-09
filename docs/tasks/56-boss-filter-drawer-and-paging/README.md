# 56 — Boss filter drawer, drop-level filtering and paging

Sliced so the container arrives before its contents: the API learns to classify an item (01), the
page moves its existing filter state into the URL (02), the drawer is built and proved with the
level range (03), and only then does the item's actual point land — class and item type narrowing
the **drops** rather than the bosses (04). Paging (05) depends on the URL state alone, so it can
land in either order relative to the drawer.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-item-type-classification.md) | `ItemType` classification on the boss-loot DTO | back-end | — | 0/7 | not-started |
| [02](02-url-backed-boss-query.md) | URL-backed `BossQuery` on `/bosses` | front-end | — | 0/5 | not-started |
| [03](03-filter-drawer-and-level-range.md) | Filter drawer, Apply/Clear, and the level range | front-end | 02 | 0/7 | not-started |
| [04](04-drop-level-class-and-type-filtering.md) | Class and item-type filtering, at the drop level | front-end | 01, 03 | 0/7 | not-started |
| [05](05-client-side-paging.md) | Client-side paging over the boss grid | front-end | 02 | 0/6 | not-started |
