# 01 — `save()` and `reload()` return the Capture

**Roadmap:** [51](../../roadmap/51-capture-repository-return-shapes.md) · **Scope:** back-end · **Depends on:** —

## Context
- `save(): SaveCaptureResultType` returns eight row counts, breaking the repository standard
  (`docs/architecture-api.md:144`, "returns aggregates and value objects — never a surrogate id,
  never a `*ReadModel`"). `SaveCaptureResultType` is a read model wearing a different suffix, and a
  bespoke shape is the thing the DAO exists to absorb.
- **`reload()` returns the same type and the roadmap does not name it.** Found while breaking this
  down. It moves with `save()` or task 03's widened guard fails on it.
- **The aggregate has no `id`.** `Capture` carries no identity field at all — `capture.mapper.ts`
  rebuilds it without one. So returning the aggregate does not surface `captureId` until identity is
  added, and `make capture-report id=<captureId>` is documented off the load output.
- **Decided, 2026-08-07** — the counts come from the use case counting the aggregate it built, not
  from persisted row tallies. `load-capture.use-case.ts:101` already does exactly this on the
  already-loaded path (`waveCount: existing.waves.length`).
- The repository drops rows the counts currently reflect: `insertCombatEvents` drops any event whose
  wave or character did not resolve (`capture.drizzle.repository.ts:339`), **silently, with no log**,
  and `insertMembers` drops unresolved members (`:294`) with a warning. On a healthy capture these
  are zero — `report-parity.integration.test.ts` asserts every combatlog entry is attributed. A drop
  is a bug to make loud, not a fact to encode in a smaller number.
- Distinct from the use case's existing `droppedEvents`, which counts *attribution* failures inside
  the aggregate. Two different drops; do not merge them.
- Now, because 52 adds methods to this same repository. Landing an attribution write on a
  non-conforming shape bakes the violation deeper.

## Technical details
- **Back-end** — `save()` returns the persisted `Capture`. The aggregate is what the caller asked to
  store, and it is the only shape the standard allows. `reload()` returns `Capture | undefined`,
  keeping today's "undefined when nothing carries that sha256, the caller decides whether that is a
  404".
- **Back-end** — `Capture` gains an identity so the returned aggregate surfaces the new row's id.
  `capture.mapper.ts` populates it on `findBySha256` too, where the row already has one.
- **Back-end** — the eight counts move to the use case, which already holds the aggregate and the
  drop tallies. `SaveCaptureResultType` is deleted from `domain/repository/`, not relocated.
- **Back-end** — the silent combat-event drop gets a warning with the same shape as the member one
  (non-negotiable #6: `new Logger(X.name)`, structured context, never interpolated, no `console.*`).
- **Back-end** — the response payload keeps every field name it has today. `captureId`, `waveCount`,
  `combatEventCount`, `skippedLines`, `droppedEvents` and `alreadyLoaded` are published and consumed.
- **Back-end** — there are **three** consumers of the counts, not two: the HTTP mapper, the
  recording-window adapter, and `reload-capture.use-case.ts:15-21`, which republishes all seven from
  the repository's return. All three move to counting the aggregate.
- **Database** — none.

## Acceptance criteria
- [x] `(integration)` `save()` returns a `Capture` carrying the new row's id
- [x] `(integration)` `reload()` returns the re-derived `Capture`, and `undefined` when nothing
      carries that sha256
- [x] `(unit)` `SaveCaptureResultType` no longer exists under `domain/repository/`
- [x] `(unit)` the load use case reports `waveCount` and `combatEventCount` counted from the
      aggregate, on both the fresh-load and already-loaded paths
- [x] `(integration)` a combat event resolving to no wave or character is logged with structured
      context rather than dropped silently
- [x] `(unit)` `toRecordingClosedResponse` still emits `captureId`, `waveCount`, `combatEventCount`,
      `skippedLines`, `droppedEvents` and `alreadyLoaded`
- [x] `(unit)` the recording-window adapter still returns the same counts to its caller
- [x] `(unit)` the reload use case reports all seven counts from the aggregate it re-derived
- [x] `(unit)` `toCapture` rebuilds a `Capture` carrying the row's id, mapping from the row rather
      than importing the Drizzle schema (gotcha #3)

## References
- `docs/architecture-api.md:138` — the repository / DAO standard, and its closing rule that the fix
  for a failure is always moving the method, never adding an exemption.
- `packages/api/src/domain/repository/capture.repository.ts` — `SaveCaptureResultType` and the
  signatures.
- `packages/api/src/infrastructure/repository/capture.drizzle.repository.ts:159` — `save`; `:215`
  `reload`; `:250` `writeDerived`, which builds the counts; `:294` and `:339` the two drop sites.
- `packages/api/src/infrastructure/repository/capture.mapper.ts:196` — `toCapture`, which rebuilds
  the aggregate without an id today.
- `packages/api/src/application/write/load-capture.use-case.ts:101` — counting from the aggregate,
  the pattern already in place; `:303` the `save` call.
- `packages/api/src/entry-point/http/dto/recording-closed-response.dto.ts:23` and
  `packages/api/src/entry-point/http/mapper/recording.mapper.ts:47` — where the counts surface.
- `packages/api/src/infrastructure/adapter/recording-window.memory.adapter.ts:113` — the second
  consumer of the counts.
- `packages/api/src/application/write/reload-capture.use-case.ts:15` — the third consumer, which
  republishes all seven; `:74` the `reload` call.
- CLAUDE.md non-negotiable 7 — repositories speak only domain objects; bespoke shapes come from a
  read-only DAO. Also #6 (logging) and gotcha #3.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
