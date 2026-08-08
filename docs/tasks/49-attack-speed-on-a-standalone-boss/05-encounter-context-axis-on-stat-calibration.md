# 05 — An encounter context axis on `stat_calibration`

**Roadmap:** [49](../../roadmap/49-attack-speed-on-a-standalone-boss.md) · **Scope:** back-end · **Depends on:** 04

## Context
- **Conditional on task 04.** Implement only if the measurement says the weight differs by
  encounter. If §4b comes back null, close this task as not needed and record why — the roadmap is
  explicit that the column must not be added before the measurement asks for it.
- `stat_calibration` is keyed on `(stat_key, objective, vocation)`; there is no column for the
  encounter. The table already grew a vocation key for exactly this reason —
  `special_tactics` is +0.56/rank on the knight and −0.09 on the paladin, and a flat
  `statKey → number` could not hold both. Encounter kind is the same problem one axis over, and
  finding a second stat that needs it is what justifies the column.
- The resolution rule already exists: `StatCalibrationSet.find` resolves vocation-specific before
  vocation-agnostic. Context mirrors that rather than reinventing it — most specific first, null
  meaning "measured on ordinary hunting", and a missing match falling through to the hand-written
  weight so a partial calibration stays usable.
- `objective-weighting.vo.ts` then needs the caller to say which context it is scoring for. Today
  `WeightingOptionsType` carries `vocation` only.

## Technical details
- **Database** — a nullable `context` alongside `vocation`, null meaning "measured on ordinary
  hunting". The unique key extends to `(stat_key, objective, vocation, context)` and keeps
  `NULLS NOT DISTINCT`, so the agnostic row collides with itself on re-seed instead of
  accumulating duplicates.
- **Database** — the migration is generated and committed, and reaches the local database through
  `make db-migrate` in place. A reset is never how a schema change lands here.
- **Back-end** — `StatCalibrationSet.find` extended to pick on context the way it already picks on
  vocation, with the fallback order settled and tested rather than implied.
- **Back-end** — `WeightingOptionsType` gains the context, and `weightOf` passes it through. An
  absent context must keep scoring exactly as it does today.
- **Back-end** — the exposed enum gets an explicit `enumName` shared across all usages
  (non-negotiable 3), and the domain object maps from the row without importing the Drizzle schema
  (non-negotiable 1).
- **Seeders** — the boss-context `attackSpeedPct` row from task 04, alongside the existing
  hunting row rather than replacing it.

## Acceptance criteria
- [ ] `(integration)` the migration adds a nullable `context` and the unique key spans
      `(stat_key, objective, vocation, context)` with `NULLS NOT DISTINCT`
- [ ] `(integration)` upserting the same `(stat_key, objective, vocation, context)` twice leaves
      one row, and the same key with a different context leaves two
- [ ] `(unit)` `find` returns the context-specific calibration over the context-null one, and falls
      back to context-null when no specific row exists
- [ ] `(unit)` `find`'s vocation resolution is unchanged when no context is passed
- [ ] `(unit)` the mapper maps a row to a `StatCalibration` carrying its context without importing
      the Drizzle schema
- [ ] `(integration)` the context enum is declared with an explicit `enumName`, shared by the schema
      and every usage, and the migration creates it under that name
- [ ] `(unit)` `weightOf` scores the boss-context weight when the context is given, and the
      hunting weight when it is omitted
- [ ] `(integration)` the seeder writes both `attackSpeedPct` rows and is idempotent across a
      second run

## References
- `packages/api/src/config/database/schemas/stat-calibration.schema.ts` — the
  `(stat_key, objective, vocation)` unique key this extends, and the `NULLS NOT DISTINCT` note.
- `packages/api/src/domain/value-object/stat-calibration.vo.ts` — `find` and its
  vocation-then-null fallback.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `WeightingOptionsType` and
  `weightOf`.
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — the `special_tactics`
  pair, the precedent for a keyed axis.
- `docs/gotchas.md` #2 — every exposed enum needs an explicit `enumName`; #3 — domain objects never
  import Drizzle schemas.
- `docs/roadmap/33-talent-planner-revamp.md` — the consumer: a non-zero weight in a boss context
  changes what the planner should say when the objective is a boss run.
- CLAUDE.md — `make db-migrate` applies migrations in place; `make db-reset` is denied.

## Implement with
`/api-feature`
