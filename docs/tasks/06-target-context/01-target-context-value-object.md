# 01 — TargetContext value object and the objective enum

**Roadmap:** [06](../../roadmap/06-target-context.md) · **Scope:** back-end · **Depends on:** —

## Context
- Every planner answers the same question against a different target. Without one shared shape,
  each planner grows its own and the UI cannot compose them.
- Pure shape first, no data source: the builders in 02 and 03 have nothing to return until the
  contract exists.

## Technical details
- **Back-end** — `domain/value-object/target-context.ts`: pure, no I/O, no framework imports.
- **Back-end** — fields: `kind` (`hunt | stage_boss | boss_run | pvp`), resistance profile per
  element, effective HP, incoming damage mix per element, expected fight duration, monster count
  and spawn cadence, and the character constraints (vocation, level, owned items).
- **Back-end** — an objective enum shared by all planners: `dps | sustain | ehp | xp_per_hour |
  gold_per_hour`, so "optimize for" is a parameter, not a fork in the code.
- **Back-end** — resistances are percentages where positive = resistant, negative = vulnerable, and
  the seven-element set is closed — a context missing an element is invalid, not defaulted.
- **Back-end** — keeping the context immutable and serializable makes every planner result cacheable
  by `(context hash, snapshot id)`. The hash is part of this slice: stable across key order,
  different whenever any field differs.
- **Back-end** — `kind` and the objective are exposed enums, so each gets an explicit `enumName`
  shared across every usage (gotcha #2, non-negotiable 3).
- **Back-end** — a context whose numbers are not derivable carries a stated uncertainty rather than
  a fabricated number; `stage_boss`, `boss_run` and `pvp` are the cases that need it today
  (docs 12 and 13 are unresolved).
- **Database** — none; contexts are derived from reference data, not stored.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` a `TargetContext` built from a complete field set exposes every field and cannot be
      mutated afterwards
- [x] `(unit)` a context missing an element from the resistance profile or the incoming damage mix
      is rejected with a built-in `@nestjs/common` exception — no custom error type
      (non-negotiable 5)
- [x] `(unit)` a positive resistance reads as resistant and a negative one as vulnerable — no
      clamping to zero
- [x] `(unit)` two contexts with the same values hash equal regardless of construction order, and
      changing any single field changes the hash
- [x] `(unit)` a context marked uncertain reports which fields are unverified, and a certain one
      reports none
- [x] `(unit)` the context round-trips through serialization unchanged
- [x] `(unit)` `TargetContextKind` and the objective enum declare an explicit `enumName`
      (gotcha #2), and `domain/` imports no Drizzle schema (gotcha #3)

## References
- Resistance values are percentages where positive = resistant, negative = vulnerable, e.g. Troll
  `{physical 0, energy 20, earth -10, fire 0, ice 0, holy 10, death -10}`.
- Objective functions must state their assumptions inline, per ground rule 4.
- `domain/value-object/element.enum.ts` — the closed seven-element set this profile is keyed by.
- `domain/value-object/vocation.enum.ts` — the vocation in the character constraints.
- `domain/persistence-isolation.architecture.test.ts` — already enforces the domain import rule.
- [docs/gotchas.md](../../gotchas.md) #2 (`enumName`) and #3 (domain is never the DB schema).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
