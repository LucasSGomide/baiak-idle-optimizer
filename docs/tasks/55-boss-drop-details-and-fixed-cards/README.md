# 55 — Boss drop details and fixed-height cards

Sliced back-end first, front-end second, and each half split by risk. 01 is one derived scalar and
a comment that admits it is inferred; 02 is the new DAO read and the deduped item catalog on the
response. On the web side 03 ships a working fixed-height card on its own — no expand state, loot
scrolling inside — and 04 layers the Radix hover card and the item detail panel on top. 02 and 03
are parallel; only 04 needs both.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-drop-percent-on-the-loot-dto.md) | `dropPercent` on the boss loot DTO | back-end | — | 6/6 | done |
| [02](02-item-catalog-join-on-the-boss-response.md) | Item catalog join on the boss catalog response | back-end | — | 0/8 | not-started |
| [03](03-fixed-height-card-and-loot-list.md) | Fixed-height boss card with a scrolling loot list | front-end | 01 | 0/6 | not-started |
| [04](04-hover-card-item-details.md) | Hover card with item details on each drop | front-end | 02, 03 | 0/7 | not-started |
