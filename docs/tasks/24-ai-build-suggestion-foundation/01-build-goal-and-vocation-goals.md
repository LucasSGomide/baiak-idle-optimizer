# 01 — `BuildGoal`, the `vocation_goal` table, and the goals endpoint

**Roadmap:** [24](../../roadmap/24-ai-build-suggestion-foundation.md) · **Scope:** back-end · **Depends on:** —

## Context
- The goal is the one input a player actually chooses, and it is **vocation-scoped**: a Knight can
  be tank, dps or balanced but never healer; a Druid's "tank" is really sustain. One flat enum
  offered to every vocation would put illegal goals in the picker.
- Which goals each vocation offers is game knowledge, and game knowledge changes without the code
  changing. So the pairing is a seeded table — adding or renaming a goal for one vocation is data,
  not a deploy.
- `BuildGoal` is the *player-facing* vocabulary. It is not a replacement for doc 06's
  `PlannerObjective` (`dps | sustain | ehp | xp_per_hour | gold_per_hour`), which stays the thing
  every deterministic planner takes. `BuildGoal` maps onto it; that mapping lives here so the
  sections in docs 25–29 all read the same translation.
- This slice lands first because both the prompt (task 04) and the picker (task 06) need the goal
  vocabulary to exist, and because the per-vocation lists are the item's one genuinely unresolved
  design question — worth settling on its own rather than mid-way through prompt assembly.
- The exposed enums the front-end will need for model and effort selection are defined here too,
  so every AI-facing enum is declared in one place with one `enumName` convention. Their *values*
  come from config in task 03; only the type lives here.

## Technical details
- **Back-end** — `BuildGoal` as an exposed enum with an explicit `enumName` shared across every
  usage (gotcha #2). Same for `AiModel` and `AiEffort` (`low | medium | high | xhigh | max`).
- **Back-end** — a mapping from `BuildGoal` to doc 06's `PlannerObjective`, in the domain, unit
  tested. `PlannerObjective` is unchanged by this task.
- **Back-end** — a read endpoint returning the goals a given vocation offers, shaped through an
  `entry-point/http/mapper/`, not a static DTO factory — doc 17 flagged two of those as drift.
- **Database** — a `vocation_goal(vocation, goal)` table with a unique constraint on the pair, and
  its migration.
- **Seeders** — `reference/vocation-goals.seeder.ts`, alongside the existing
  `config/database/seeders/reference/` seeders.
- **Back-end** — the repository speaks domain objects and never returns Drizzle rows (gotcha #3,
  non-negotiable #7).
- **Back-end** — no `console.*`; `new Logger(X.name)` with structured context (non-negotiable #6).

## Acceptance criteria
- [ ] `(manual)` the per-vocation goal lists are decided and written into the seeder — Knight,
      Druid, Paladin and Sorcerer each have an explicit, justified set
- [ ] `(integration)` the migration creates `vocation_goal` with a unique constraint on
      `(vocation, goal)`
- [ ] `(integration)` running the seeder twice leaves one row per pair
- [ ] `(integration)` every vocation has at least one seeded goal — no vocation yields an empty
      picker
- [ ] `(integration)` the endpoint returns only the goals seeded for the requested vocation
- [ ] `(integration)` an unknown vocation yields an empty list rather than throwing
- [ ] `(unit)` every `BuildGoal` maps to exactly one `PlannerObjective`
- [ ] `(unit)` the mapper builds the response from domain objects without importing a Drizzle
      schema (gotcha #3)
- [ ] `(unit)` `BuildGoal`, `AiModel` and `AiEffort` each declare an explicit `enumName`, and the
      same name is used at every usage site (gotcha #2)

## References
- `packages/api/src/domain/value-object/planner-objective.enum.ts` — doc 06's shared objective;
  `BuildGoal` maps onto it and does not replace it.
- `packages/api/src/config/database/seeders/reference/` — the existing reference seeders and their
  registration in `static-data.seeder.ts`.
- `packages/api/src/config/database/schemas/` — where the Drizzle schema file belongs.
- Doc 06 as-built: response shaping goes through an `entry-point/http/mapper/`.
- `docs/gotchas.md` #2 (`enumName` shared across all usages), #3 (no Drizzle in domain).
- Non-negotiable #6 (`new Logger(X.name)`), #7 (repositories speak domain objects).
- `make codegen` re-emits `openapi.json` and the web client; both committed, `make check` fails if
  stale.

## Implement with
`/api-feature`
