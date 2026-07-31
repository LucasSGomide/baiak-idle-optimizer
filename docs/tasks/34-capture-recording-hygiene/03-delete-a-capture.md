# 03 — Delete a capture

**Roadmap:** [34](../../roadmap/34-capture-recording-hygiene.md) · **Scope:** back-end · **Depends on:** —

## Context
- There is no way to delete a capture. A run spoiled mid-way — the operator walked away, the party
  wiped, the wrong build was loaded — stays in the data set and silently pollutes any aggregate
  built over it. Roadmap 05's analytics and roadmap 32's A/B comparisons both average over whatever
  rows exist.
- **Decided (was a roadmap blocker): hard delete, not a soft-delete flag.** A flag would have to be
  filtered on in every aggregate in doc 05 and every listing forever, and forgetting it once
  silently corrupts a number. Deletion is rare and operator-driven, and the underlying NDJSON file
  is gone with the window anyway.
- The cascades already exist. Every child of `capture` — directly or through `wave` — declares
  `onDelete: 'cascade'`, so one `DELETE` on `capture` removes `wave`, `combat_event`, `cast_event`,
  `attack_tick`, `yield_event`, `levelup_event`, `wave_stat`, `capture_member` and `capture_stat`.
  No schema change is needed for any of it.
- **`character_snapshot` rows are left alone.** A snapshot is deduplicated on `build_hash` and
  shared: other captures bracket against it, and it is the record of a build, not of a run. Deleting
  one because a capture referenced it would destroy history that outlives the capture.

## Technical details
- **Back-end** — a delete route on `capture.controller.ts` taking the capture id, responding 204.
  An unknown id is a `NotFoundException` from `@nestjs/common` — no custom error type
  (non-negotiable 5).
- **Back-end** — a `deleteById` on the capture repository. It is a write, so it belongs on the
  repository, not on a DAO (non-negotiable 7). No aggregate is loaded first — the row's children go
  by cascade, so reading 34k combat events to delete them would be pure cost.
- **Database** — no migration. Every cascade this relies on is already declared.
- **Back-end** — deleting frees the `file_sha256`, so the same NDJSON could be loaded again. That is
  the correct behaviour, not a hole: the sha256 constraint exists to stop accidental double-loads,
  and a deliberate delete-then-reload is the operator saying otherwise.

## Acceptance criteria
- [x] `(integration)` deleting a capture removes its `wave`, `combat_event`, `capture_member`,
      `wave_stat` and `capture_stat` rows
- [x] `(integration)` deleting a capture removes its `cast_event`, `attack_tick`, `yield_event` and
      `levelup_event` rows
- [x] `(integration)` deleting a capture leaves the `character_snapshot` rows it referenced in place,
      including one referenced by no other capture
- [x] `(integration)` deleting a capture leaves every other capture and its children untouched
- [x] `(integration)` deleting an unknown capture id responds 404
- [x] `(integration)` a deleted capture's file sha256 no longer resolves, so the same file loads
      again as a new capture

## References
- `packages/api/src/config/database/schemas/capture.schema.ts:73,102,137,161,180,200,224,256,313` —
  every `onDelete: 'cascade'` this relies on.
- `packages/api/src/domain/repository/capture.repository.ts` — the write-side contract to extend.
- `packages/api/src/infrastructure/repository/capture.drizzle.repository.ts:94` — `findBySha256`,
  the sha256 lookup a delete frees up.
- `packages/api/src/entry-point/http/controller/capture.controller.ts` — where the route goes.
- `docs/roadmap/05-combat-analytics.md` — the aggregation a spoiled capture pollutes, and which
  needs no change under a hard delete.
- `docs/architecture-api.md`, Write path — repository versus DAO.
- Non-negotiable 7 — repositories speak domain objects; bespoke read shapes come from a DAO.

## Implement with
`/api-feature`
