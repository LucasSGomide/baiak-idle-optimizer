# 02 — Boss catalog read endpoint

**Roadmap:** [37](../../roadmap/37-boss-catalog.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The screen filters and sorts in memory, so this endpoint returns **all 96 bosses in one response**
  with everything a card needs. No query parameters, no pagination.
- Payload is bounded and known: 96 bosses, mean 26 loot entries each, max 65, 2,498 loot rows total
  — roughly 200KB against a local API. One Tanstack Query cache entry.
- Effective HP is the one computed value. `monsters.json` says Oberon has 60,000 HP; the in-game
  bosstiary shows **270,000**, exactly 4.5×. A card showing 60,000 would be wrong, so the API
  multiplies. The factor is one named constant because roadmap 12 will replace it with a real
  `monster_variant` model, and it must be correctable in a single place.
- Read-only. Bespoke shape, so it is a DAO and never a repository method (non-negotiable 7).

## Technical details
- **Back-end** — one read-only DAO returning all 96 bosses with `min_level`, `rarity`,
  `summon_count`, the monster's base HP, exp and damage range, its seven `monster_resist` rows, its
  dealt elements, its full `monster_loot` list, and its summons. No write side, no repository.
- **Back-end** — `BOSS_HP_FACTOR = 4.5`; effective HP is `base_hp × BOSS_HP_FACTOR`, computed in
  the API. Base HP stays in the response alongside it so the derivation stays inspectable.
- **Back-end** — exp ships unmultiplied: `boss.exp` is 100% in `adminConfig.monsterMult`.
- **Back-end** — `deals` elements come from the monster's `abilities` blob with `healing` dropped;
  it is not a damage element. `target-reference.dao.ts:23` documents the identical exclusion — 58 of
  the ability entries across the 96 are `healing`.
- **Back-end** — loot is returned in full and ordered `chance asc, item_key asc`. Ties are frequent
  (Dragon Pack has four items at 600), so the tiebreak is what makes "rarest first" deterministic.
  The screen slices the head of that list; the API does not decide how many to show.
- **Back-end** — `monster_loot.item_key` is the raw display name (`"falcon shield"`,
  `monster.mapper.ts:66`), so it is returned as-is with no `item` join.
- **Back-end** — a controller under `packages/api/src/entry-point/http/controller`, its response DTO
  and a mapper, following `target-context.controller.ts`. The DTO's element and rarity fields use
  the shared enums so the generated client gets one type each (gotcha #2).
- **Back-end** — `make codegen` re-emits `packages/api/openapi.json` and
  `packages/web/src/api/generated`; both are committed and CI fails if they are stale.

## Acceptance criteria
- [ ] `(integration)` the endpoint returns all 96 seeded bosses in one response
- [ ] `(integration)` each boss carries exactly seven resist entries, one per element
- [ ] `(integration)` a boss's loot is ordered `chance asc, item_key asc`, so equal chances are
      returned in a stable order
- [ ] `(unit)` effective HP is base HP times `BOSS_HP_FACTOR`, and base HP is returned alongside it
- [ ] `(unit)` Oberon's 60,000 base HP maps to 270,000 effective, matching the bosstiary
- [ ] `(unit)` exp is returned unmultiplied
- [ ] `(unit)` an `abilities` entry with element `healing` is excluded from the dealt elements, and
      a monster whose only abilities are `healing` yields an empty list
- [ ] `(unit)` a boss with no summons returns an empty list rather than being omitted from the
      response
- [ ] `(integration)` the response DTO's rarity and element fields carry the shared enum names in
      `openapi.json` (gotcha #2)
- [ ] `(unit)` the catalog read is a DAO with no write side and no repository method, satisfying
      `persistence-isolation.architecture.test.ts` (non-negotiable 7)

## References
- Oberon: `monsters.json` 60,000 HP, in-game bosstiary 270,000 — exactly 4.5×.
- 4.5 = `monster 200% × boss 150% × 1.5`. The same shape gives stage bosses
  `monster 200% × stageBoss 300% × 1.5` = 9.0 against roadmap 12's measured ~9.45. First hypothesis
  to fit both, and still one data point — see 37's Blockers before treating it as exact.
- Ability elements across the 96: death 113, physical 77, fire 60, energy 44, earth 35, ice 21,
  holy 10, plus `healing` 58 which is excluded. **1 boss declares no abilities at all.**
- 61 of 96 declare no negative resist. Zero and positive values are normal and must be returned as
  they are — task 04 orders by them.
- Loot: mean 26 entries per boss, max 65, 2,498 rows total. Whole payload is ~200KB.
- Stage-boss base HP tops out at 21,000. The 96 run 3,200 → 850,000, median ~290,000 — already
  boss-scale in the source, which is why the factor is small and applies uniformly.
- `packages/api/src/application/dao/target-reference.dao.ts` — the read-model interface style, the
  injection symbol, and the `healing` exclusion note at line 23.
- `packages/api/src/infrastructure/dao/target-reference.drizzle.dao.ts` — the join style against
  `monster` and its child tables.
- `packages/api/src/entry-point/http/controller/target-context.controller.ts` — controller, DTO and
  mapper layout, and the explicit `@Inject` that keeps the DAO a value import.
- `docs/architecture-api.md`, Read path — DAO versus repository.
- `docs/gotchas.md` #2 — exposed enums need an explicit shared `enumName`.

## Implement with
`/api-feature`
