# 01 — `dropPercent` on the boss loot DTO

**Roadmap:** [55](../../roadmap/55-boss-drop-details-and-fixed-cards.md) · **Scope:** back-end · **Depends on:** —

## Context
- The drop table shows a raw `chance` integer because nothing documented its denominator, so
  `formatChance` (`boss-format.util.ts:56`) refuses to print a percentage.
- The data settles it: of 5,311 loot rows in `data/monsters.json`, 344 sit at exactly `100000` and
  are the guaranteed coin drops; nothing lands between `100001` and the single non-boss outlier
  (`werefox` gold coin, `405000`). Boss loot maxes at exactly `100000`, so `chance / 1000` is the
  percent and no tier scale is needed.
- The division belongs in the API, not the web (non-negotiable 9). This slice ships that one field
  so the front-end slices have something to render.

## Technical details
- **Back-end** — `BossLootResponseDto` gains `dropPercent: number` (`chance / 1000`, mapped in
  `boss-catalog.mapper.ts`). `chance` stays so the source figure remains inspectable, and its
  "never joined to the item catalog" comment is rewritten.
- **Back-end** — the `dropPercent` DTO comment must say the `/1000` denominator is **derived from
  the seeded data, not stated by the game**, the way `EFFECTIVE_HP_HINT` does. No
  `docs/knowledge-base/wiki/` page documents loot chance and `data/server-config.json` carries no
  loot rate.
- **Back-end** — `maxAmount` stays in the DTO. It stops being rendered later; that is a front-end
  decision, not a DTO change.
- **Back-end** — regenerate the OpenAPI document and the web client (`make codegen`); both are
  committed and `make codegen-check` fails if they are stale.

## Acceptance criteria
- [x] `(unit)` `BossCatalogMapper` maps a loot row with `chance: 100000` to `dropPercent: 100`
- [x] `(unit)` `BossCatalogMapper` maps a loot row with `chance: 250` to `dropPercent: 0.25`
- [x] `(unit)` the mapped loot DTO still carries the original `chance` and `maxAmount` untouched
- [x] `(unit)` the `dropPercent` `@ApiProperty` description states the `/1000` denominator is
      derived from seeded data, not documented by the game
- [x] `(unit)` the `chance` `@ApiProperty` description no longer claims the key is never joined to
      the item catalog
- [x] `(manual)` `make codegen-check` passes with the regenerated `openapi.json` and web client
      committed

## References
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts`
- `packages/api/src/entry-point/http/mapper/boss-catalog.mapper.ts`
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md)
- [docs/gotchas.md](../../gotchas.md) — codegen drift

## Implement with
`/api-feature`
