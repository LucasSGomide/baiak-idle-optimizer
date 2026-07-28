# 02 — fromMonster builder and snapshot variant multipliers

**Roadmap:** [06](../../roadmap/06-target-context.md) · **Scope:** back-end · **Depends on:** 01

## Context
- A single monster is the simplest target and the one every other builder is composed from — the
  hunt builder in 03 averages what this one produces.
- The server multipliers live in the capture's `game_snapshot`; hardcoding them would silently rot
  the day the server retunes.

## Technical details
- **Back-end** — builder `fromMonster(monsterId, variant)` for a single boss or a single monster.
- **Back-end** — `variant` applies the server multipliers from the capture's `game_snapshot`
  (`monster 200%`, `boss 150%`, `stageBoss 300%`) rather than hardcoding them. `game_snapshot`
  stores `monster_mult` verbatim, so the builder reads it, it does not reshape it.
- **Back-end** — a read-only DAO supplies the monster, its seven `monster_resist` rows and the
  snapshot's `monster_mult` — repositories speak domain objects, bespoke read shapes come from a DAO
  (non-negotiable 7).
- **Back-end** — the `BASE` vs `OVERRIDE` immunity conflict is closed as `OVERRIDE`: an `OVERRIDE`
  resistance wins over a `BASE` one for the same element, and the builder must not treat a `BASE`
  immunity as absolute.
- **Back-end** — `stage_boss` carries a stated uncertainty rather than a number: boss stat
  derivation is unresolved (doc 12), so the multiplier is applied and the result flagged unverified.
- **Back-end** — no PVP builder in this slice; `fromOpponent(...)` has no data source yet (doc 13).
- **Back-end** — the builder is a use case, and a use case never imports another use case
  (gotcha #4, non-negotiable 2).
- **Database** — none; contexts are derived from reference data, not stored.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` `fromMonster` produces a context whose resistance profile is the monster's seven
      elements and whose effective HP is the monster's HP scaled by the variant multiplier
- [x] `(unit)` the multipliers come from the supplied snapshot — a snapshot declaring different
      values produces a different context, with nothing hardcoded
- [x] `(unit)` an `OVERRIDE` resistance wins over a `BASE` one for the same element, and a `BASE`
      immunity does not make the element unhittable
- [x] `(unit)` a `stage_boss` context is flagged unverified and names the fields doc 12 has not
      resolved
- [x] `(unit)` an unknown monster id raises `NotFoundException` from `@nestjs/common` — no custom
      error type (non-negotiable 5)
- [x] `(integration)` the DAO returns a monster with all seven resist rows and the snapshot's
      `monster_mult` against a real Postgres
- [x] `(unit)` the mapper produces the domain context without importing a Drizzle schema (gotcha #3)

## References
- The `BASE` vs `OVERRIDE` immunity conflict is closed as `OVERRIDE` — earth landed for 1.7M damage
  across 2,115 hits on a monster `BASE` records as fully immune.
- Measured effective HP from captures is the ground truth to validate any computed context against.
- `config/database/schemas/monster.schema.ts` — `monster`, `monster_resist` (one row per element,
  the seven-value set is closed).
- `config/database/schemas/game-snapshot.schema.ts` — `monster_mult` held verbatim from
  `adminConfig.monsterMult`.
- `config/database/schemas/resist-conflict.schema.ts` — where the `BASE`/`OVERRIDE` disagreement is
  recorded.
- `application/dao/stat-reference.dao.ts` and `infrastructure/dao/stat-reference.drizzle.dao.ts` —
  the read-only DAO pair to model this one on.
- [docs/gotchas.md](../../gotchas.md) #3 (domain is never the DB schema) and #4 (no use case imports
  another).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
