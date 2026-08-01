# 37 — Boss catalog

Tasks for [roadmap 37](../../roadmap/37-boss-catalog.md).

Both dependencies (roadmap 02 and 16) are `done`, so all four tasks are implementable now. They run
strictly in order — each depends on the one before it.

**The 96 boss monsters are already seeded.** Roadmap 02 loaded all 276 `monsters.json` entries, so
resists, abilities and loot exist today. `data/bosses.json` is the only reference file never loaded,
and all it adds is `min_level`, `rarity` and `summons`.

**Two numbers drive most of the design.** Oberon reads 60,000 HP in `monsters.json` and 270,000 in
the in-game bosstiary — exactly 4.5×, which is why task 02 multiplies rather than showing the raw
value. And 61 of 96 bosses declare no negative resist, which is why task 04 sorts by resistance
instead of filtering on it.

Tasks 03 and 04 are split so the screen ships before its controls: a level-ordered grid of 96 cards
is useful on its own, and every control in 04 layers on without changing the card.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-boss-tables-and-seeder.md) | Boss tables, rarity enum and seeder | back-end | — | 0/8 | not-started |
| [02](02-boss-catalog-endpoint.md) | Boss catalog read endpoint | back-end | 01 | 0/10 | not-started |
| [03](03-boss-catalog-screen.md) | Boss catalog screen: grid, cards and nav | front-end | 02 | 0/8 | not-started |
| [04](04-search-filters-and-resist-sort.md) | Search, filters, resist sort and level cap | front-end | 03 | 0/9 | not-started |
