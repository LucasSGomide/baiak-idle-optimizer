# 01 — `ItemType` classification on the boss-loot DTO

**Roadmap:** [56](../../roadmap/56-boss-filter-drawer-and-paging.md) · **Scope:** back-end · **Depends on:** —

## Context
- The boss page wants to filter **drops** by what they are — a druid asking for rods, not for 65
  rows of knight gear. Nothing in the API says what an item *is* today: the front-end would have to
  read `wt`, `slot` and `vocs` and decide, which is rule-shaped calculation it may not hold
  (non-negotiable 9, and the doc comment at `boss-filter.util.ts:5` draws exactly that line).
- The classification is a **rule**, not a lookup: `wt=wand` is a wand for a sorcerer and a rod for a
  druid, and an item usable by both is genuinely both. So the field is an array, not a scalar.
- Ships independently — the DTO grows a field and nothing consumes it yet. The front-end slice
  (04) needs it in the generated client before it can offer the control.

## Technical details
- **Back-end** — new `ItemType` enum (`enumName: 'ItemType'`, non-negotiable 3): `sword`, `axe`,
  `club`, `distance`, `fist`, `wand`, `rod`, `shield`, `helmet`, `armor`, `legs`, `boots`, `amulet`,
  `ring`, `ammo`, `sellable`. Exposed-only; no Postgres enum, no migration.
- **Back-end** — `BossLootItemResponseDto` gains `itemTypes: ItemType[]`, an **array**: `wt=wand`
  with `vocs={sorcerer,druid}` is both a wand and a rod, and 3 boss-loot items are exactly that.
  Everything else resolves to one. The classification is API-side because it is a rule, which is
  what `boss-filter.util.ts:5` says the front-end may not hold (non-negotiable 9).
- **Back-end** — the rules: `wt=wand` splits on `vocs` (sorcerer → `wand`, druid → `rod`, both →
  both); the other five `wt` values map straight through; `slot` with no `wt` maps to its slot name;
  `slot is null` → `sellable`. Lives beside `BossLootItemReadModel`, not in the DAO's SQL.
- **Back-end** — `ApiItemTypeProperty` joins the existing enum decorators in
  `api-enums.decorator.ts`.
- **Back-end** — `make codegen` after the DTO change; both `openapi.json` and
  `packages/web/src/api/generated` are committed and `make codegen-check` fails if they are stale.
- **Back-end** — `vocs` null means **any vocation** (see the comment on the existing field), so a
  `wt=wand` with null `vocs` classifies as both `wand` and `rod`.

## Acceptance criteria
- [ ] `(unit)` `wt=wand` with `vocs={sorcerer,druid}` classifies as `['wand', 'rod']`, and each
      single vocation to just its own
- [ ] `(unit)` the five non-`wand` weapon types map straight through to the same-named `ItemType`
- [ ] `(unit)` an item with a `slot` and no `wt` classifies to its slot name, and one with a null
      `slot` classifies as `['sellable']`
- [ ] `(unit)` every classification returns a non-empty array — no boss-loot item comes back
      unclassified
- [ ] `(integration)` the boss catalog endpoint returns `itemTypes` on every loot item, with the
      classification computed outside the DAO's SQL
- [ ] `(unit)` `ItemType` is registered with an explicit `enumName: 'ItemType'` shared across every
      usage (non-negotiable 3)
- [ ] `(manual)` `make codegen-check` passes with the regenerated `openapi.json` and web client
      committed

## References
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts:169` —
  `BossLootItemResponseDto`, and the `vocs` comment stating that null means any vocation.
- `packages/api/src/entry-point/http/decorator/api-enums.decorator.ts` — where `ApiItemTypeProperty`
  joins the existing enum decorators.
- `packages/api/src/domain/value-object/equip-slot.enum.ts` and `vocation.enum.ts` — the two enums
  the classification reads.
- `packages/web/src/features/boss/utils/boss-filter.util.ts:5` — the non-negotiable 9 line this
  slice keeps the front-end on the right side of.
- `docs/gotchas.md` #2 — every exposed enum has an explicit `enumName`.
- Roadmap blockers worth carrying: `rod` is inferred, not stated — a game deploy giving a druid a
  genuine wand would misfile it; `sellable` is a negative definition (`slot is null`, 330 of 754
  boss-loot keys); `ammo` has exactly one item in the whole set and ships anyway.

## Implement with
`/api-feature`
