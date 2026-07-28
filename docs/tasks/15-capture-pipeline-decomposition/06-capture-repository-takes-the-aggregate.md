# 06 — CaptureRepository takes the aggregate only

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 05

## Context
- `CaptureRepository` exposes five row-writers keyed by a surrogate `captureId`, which is why the
  use case ever had to hold wave indexes, character ids and `Attributed*Type` shapes.
- Task 05 put all of that inside `Capture`, so the API can now be the aggregate.

## Technical details
- **Back-end** — `CaptureRepository` collapses to `save(capture)` and
  `findBySha256(): Capture | undefined`. The five surrogate-id row-writers — `findIdBySha256`,
  `saveCombatEvents`, `saveMembers`, `linkSnapshots`, `saveFxEvents` — go, along with the
  `Attributed*Type` shapes they forced the use case to hold. A repository's whole API is the
  aggregate.
- **Back-end** — the write stays one transaction over the whole aggregate: capture, waves, combat
  events, roster, snapshot links and the four `fx` tables commit together or not at all.
- **Back-end** — the two materialisations keep their current guarantee. `wave_stat` is a set-based
  aggregate over the combat event rows in the same transaction that writes them, and `capture_stat`
  rolls up from `wave_stat` after the `yield_event` rows exist. A capture whose events commit
  without its stats reads as empty, so the rows and the numbers become visible together.
- **Back-end** — combat events still batch (~34k rows per capture); a mid-flight failure leaves none
  behind.
- **Back-end** — surrogate keys stay out of the domain (gotcha #3): resolving `hunt_game_key` to a
  `hunt` row, `foe_name` to a `monster` row and members to `character_id` is the repository's and
  its mapper's job, driven by what the aggregate carries.
- **Back-end** — DAOs are untouched. They stay read-only and keep returning `*ReadModel`s.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` `CaptureRepository` exposes exactly `save` and `findBySha256`; no method takes a
      `captureId`
- [x] `(unit)` `findBySha256` returns a `Capture` aggregate, or undefined for an unknown hash — the
      use case no longer receives a bare id
- [x] `(integration)` `save` persists capture, waves, combat events, roster, snapshot links and the
      four `fx` tables in one transaction
- [x] `(integration)` a failure part-way through the write leaves no rows behind, including no
      `wave_stat` or `capture_stat`
- [x] `(integration)` `wave_stat` and `capture_stat` hold the same numbers they did before the
      collapse for the reference capture
- [x] `(integration)` saving a capture whose sha256 already exists writes nothing
- [x] `(unit)` the mapper maps rows to `Capture` without a runtime Drizzle schema import
      (gotcha #3)
- [x] `(integration)` loading the reference capture produces the counts task 01 pinned

## References
- `domain/repository/capture.repository.ts` — the six methods and the `Attributed*Type` shapes being
  removed, and the transaction/materialisation contracts to preserve verbatim.
- `infrastructure/repository/capture.drizzle.repository.ts`, `capture.mapper.ts`.
- `application/dao/capture.dao.ts` — the read side, deliberately unchanged.
- [docs/gotchas.md](../../gotchas.md) #3 — domain objects never import Drizzle schemas; map between
  them.
- `domain/persistence-isolation.architecture.test.ts` — the existing runtime-import guard.

## Implement with
`/api-feature`
