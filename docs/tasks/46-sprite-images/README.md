# 46 — Item and monster sprites on every screen that names one

Sliced into a foundation and two independent call-site tasks. 01 builds the config entry, the
manifest hook and the `<Sprite>` component, ending green but wiring no screen. 02 and 03 both depend
on 01 and not on each other, split by sprite shape rather than by file: 02 takes the monsters, where
coverage is 96/96 and there is no unknown, and 03 takes the items, where 1380 of 9,760 have a sprite
and the join key's casing is unverified against the seeded table. Both touch `boss-card`, on
disjoint lines.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-manifest-hook-and-sprite-component.md) | Sprite config, manifest hook and the `<Sprite>` component | front-end | — | 0/9 | not-started |
| [02](02-monster-sprites-on-the-boss-card.md) | Monster sprites on the boss card | front-end | 01 | 0/7 | not-started |
| [03](03-item-sprites-and-coverage-check.md) | Item sprites on equipment and boss loot, and the coverage check | front-end | 01 | 0/7 | not-started |
