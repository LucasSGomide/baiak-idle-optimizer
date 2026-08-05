# 03 — Item sprites on equipment and boss loot, and the coverage check

**Roadmap:** [46](../../roadmap/46-sprite-images.md) · **Scope:** front-end · **Depends on:** 01

## Context
- Two item call sites: the equipped-gear list on the character panel, and the drop table on the boss
  card. Both already render a raw display name, which is what the manifest is keyed by.
- This slice carries the roadmap item's only real unknown. **1380 of 9,760 items have a sprite**,
  and the 1380/1380 subset check was run against `data/items.json` — not against what roadmap 02
  actually wrote to the `item` table, and not against `BossLootResponseDto.itemKey`, which is
  documented as "the raw display name the game ships — never joined to the item catalog".
- So the first thing this task does is measure. If the equipped and looted keys resolve, the
  fallback is rare and the design stands. If casing or spacing differs, that finding is worth more
  than the wiring, and it should be reported before any normalisation is invented.
- Independent of 02 — both depend only on 01, neither on each other.

## Technical details
- **Front-end** — measure first, wire second. Compare the real `game_key` values the API returns for
  equipment, and the real `itemKey` values in `boss.loot`, against the manifest's `items` keys.
  Report the hit rate and any key that differs only by casing or punctuation.
- **Front-end** — if keys differ only by case, **do not** silently normalise. A mismatch between
  what roadmap 02 seeded and what the game serves is a data finding; raise it and stop rather than
  papering over it in the view layer.
- **Front-end** — `character-state-panel.component.tsx:159` renders
  `<Abbreviated full={piece.itemGameKey}>`. The sprite goes beside it, keyed on `piece.itemGameKey`.
- **Front-end** — `boss-card.component.tsx:122` renders `boss.loot`, both the rarest-drops and the
  expanded all-drops views. The sprite is keyed on `itemKey`, and both views get it.
- **Front-end** — the sprite is additive. Both call sites keep their existing text exactly; the
  `Abbreviated` wrapper, the tier badge and the attribute badges are untouched.
- **Front-end** — items are a single 32×32 PNG, so no crop and no spritesheet handling. That is all
  in `<Sprite>` already.
- **Front-end** — a name absent from the manifest renders no image, and the slot keeps its size so
  neither the equipment list nor the loot table reflows. Given 1380/9,760 coverage this is the
  common path, not the edge case, and must look deliberate.
- **Front-end** — `boss.gameKey` and `summon.gameKey` on the same component belong to 02. Do not
  wire them here.

## Measured (2026-08-04)

| Key set | Resolves against the manifest | Casing mismatches |
|---|---|---|
| Distinct `monster_loot.item_key` (1,235) | 1,231 — **99.7%** | 0 |
| Equippable items, i.e. carry a `slot` (1,688) | 619 — **36.7%** | 0 |

- **No normalisation is needed and none was written.** Not one key differs from a manifest key by
  casing, spacing or punctuation, and every manifest key exists in `data/items.json`.
- **The seeded table was not a separate risk.** `items.seeder.ts:16` maps
  `Object.entries(items.json.items)` straight to `game_key`, so the table's keys *are* the JSON
  keys — the roadmap blocker was answered by reading the seeder rather than by booting a database.
- **The two call sites are not alike.** Drop tables are effectively fully sprited; equipment is not,
  and the empty slot is the common case there rather than the exception.
- A fixture bug fell out of this: `character.mock.ts` carried `itemGameKey: 'crystal_sword'`, which
  cannot occur — no key in `data/items.json` contains an underscore, and
  `character-snapshot.mapper.ts:88` resolves the value against `item.game_key` to get an id.

## Acceptance criteria
- [x] `(manual)` the real `itemGameKey` values from an equipment response and the real `itemKey` values from a boss's loot are compared against the manifest's `items` keys, and the hit rate for each is recorded on this task
- [x] `(unit)` an equipped piece renders an item sprite resolved from `piece.itemGameKey`, with its slot label, name, tier badge and attributes unchanged
- [x] `(unit)` a boss loot row renders an item sprite resolved from `itemKey` in the rarest-drops view
- [x] `(unit)` the same loot row renders its sprite in the expanded all-drops view
- [x] `(unit)` an item absent from the manifest renders its row with text only and no sprite, and the row keeps its height
- [x] `(unit)` no `color` or `abbr` fallback badge is rendered — absence of a sprite means absence of an image
- [x] `(integration)` the character page renders equipment sprites against an MSW-served manifest, with the equipment response and the manifest fetched independently

## References
- `packages/web/src/features/character/components/character-state-panel.component.tsx:159` — the
  `EquipmentPiece` row and its `Abbreviated` name.
- `packages/web/src/features/boss/components/boss-card.component.tsx:122` — the loot table, rarest
  drops collapsed and all drops expanded.
- `packages/web/src/api/generated/model/bossLootResponseDto.ts` — `itemKey` is "the raw display name
  the game ships — never joined to the item catalog".
- `packages/api/src/config/database/schemas/item.schema.ts:28` — `game_key` is the item's display
  name and its natural key, unique per `item_game_key_key`.
- `items` in the manifest maps name → path, e.g. `"bow" → object/3350.png?v=4`. All 1380 keys are a
  subset of `data/items.json`'s 9,760 — exact match, no normalisation. Verified 2026-08-04 against
  the JSON file, **not** against the seeded table.
- `docs/architecture-web.md` — the integration tier runs on MSW; cross-feature imports are
  restricted by oxlint, so `<Sprite>` is reached through `shared/ui`.
- Non-negotiable 9 — the front-end is dumb. A name→URL dictionary lookup is a lookup; inventing a
  key-normalisation rule here would not be, and is why the measurement comes first.

## Implement with
`/web-feature`
