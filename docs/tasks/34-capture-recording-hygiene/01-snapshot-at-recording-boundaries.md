# 01 — Snapshot at recording boundaries

**Roadmap:** [34](../../roadmap/34-capture-recording-hygiene.md) · **Scope:** back-end · **Depends on:** —

## Context
- A capture links to whatever character snapshot happened to be newest, and nothing forces one to
  exist. Captures 5 and 6 (both Draken, 2026-07-31) both point at `start_snapshot_id = 4`, taken
  2026-07-30 23:42 — roughly 13 hours before either run. The talent respec performed between the
  two runs is recorded nowhere, so the pair is unusable as an A/B.
- `end_snapshot_id` is null on every capture recorded so far. Nothing records what the character
  looked like when a run finished.
- **Linking needs no new code.** `load-capture.use-case.ts:337` already resolves both ids by
  *time-bracketing* the capture window against existing `character_snapshot` rows. Both sides are
  null only because no snapshot exists on either side of a run. Taking one at each boundary is the
  whole fix.
- That makes ordering the entire correctness question: the start snapshot's `captured_at` must
  precede the capture window, and the stop snapshot's must follow it, or the bracket finds nothing.
- **Decided (was a roadmap blocker): the stop snapshot fires on every recording, not on request.**
  Only-on-request makes the A/B protocol depend on the operator remembering, which is the exact
  failure this item exists to fix. The cost is one `characters.list` read per boundary.
- **Decided (was a roadmap blocker): a levelup mid-recording does not stop the recorder.** Levelling
  adds one talent point that is not spent mid-run plus small HP/mana, which does not move a damage
  rate meaningfully. Roadmap 04's resolved "flag, do not split" stance stands unchanged.

## Technical details
- **Back-end** — take a character snapshot when recording starts and again when it stops, and let
  the existing bracketing link both. Snapshotting is already a use case
  (`SnapshotCharactersUseCase`, driven by `make character-snapshot`); the gap is that nothing
  invokes it around a recording.
- **Back-end** — the **start** snapshot is composed in `capture-recording.controller.ts`: `await`
  the snapshot, *then* call `StartRecordingUseCase`. A use case may never import another use case
  (gotcha #4), so the entry point is where the two are put together. Awaiting first is also what
  guarantees `captured_at < window.startedAt`.
- **Back-end** — the **stop** snapshot goes in `InMemoryRecordingWindowAdapter.close()`, before
  `loadCaptureUseCase.execute()`. It cannot go in the controller: the expiry timer closes windows
  with no request behind them, and a deadline-closed run must snapshot too. The adapter is
  infrastructure, so reaching a use case from it is already the established shape there.
- **Back-end** — asymmetric failure handling. A failing snapshot at **start** rejects the start, so
  the operator retries rather than recording an unlabelled run. A failing snapshot at **stop** is
  logged and the capture still loads — the frames are already on disk and losing a hunt to a failed
  read is worse than a missing end link.
- **Back-end** — dedupe still applies. `character-snapshot.drizzle.repository.ts` deduplicates on
  `build_hash`, so a start and stop with no build change is one row referenced twice, not two rows.
  Do not defeat that to force a second row.
- **Back-end** — no schema change. `start_snapshot_id` and `end_snapshot_id` both already exist.

## Acceptance criteria
- [x] `(unit)` the start route snapshots before opening the window, so the snapshot's `captured_at`
      precedes the window's `startedAt`
- [x] `(unit)` a snapshot that throws at start leaves no window open and surfaces the failure
- [x] `(unit)` `StartRecordingUseCase` does not import `SnapshotCharactersUseCase` — the two are
      composed in the controller (gotcha #4)
- [x] `(unit)` closing a window snapshots on the expiry path as well as the stop route, since both
      go through `close()`
- [x] `(unit)` a snapshot that throws at stop still loads the capture and logs the failure
- [x] `(integration)` a recording started and stopped with an unchanged build links
      `start_snapshot_id` and `end_snapshot_id` to the same deduplicated row
- [x] `(integration)` a build changed between start and stop links two different snapshot rows and
      flags the capture heterogeneous
- [x] `(integration)` the stop snapshot's `captured_at` is later than the capture's `ended_at`, so
      the existing bracketing resolves it as the end side

## References
- `packages/api/src/application/write/load-capture.use-case.ts:317-343` — `link()` and
  `listSnapshotBrackets`, the time-bracketing this task feeds rather than replaces.
- `packages/api/src/infrastructure/adapter/recording-window.memory.adapter.ts:85` — `close()`, the
  single close path shared by the stop route and the expiry timer.
- `packages/api/src/entry-point/http/controller/capture-recording.controller.ts` — where the start
  composition goes.
- `packages/api/src/application/write/snapshot-characters.use-case.ts` — its doc comment already
  anticipates capture hooks calling it, never the CLI command.
- `packages/api/src/config/database/schemas/capture.schema.ts:44-49` — both link columns exist and
  are nullable.
- `docs/roadmap/03-character-snapshots.md` — the `build_hash` dedupe a start/stop pair must not
  break.
- `docs/gotchas.md` #4 — a use case never imports another use case.
- `docs/architecture-api.md` — entry point as the composition seam.

## Implement with
`/api-feature`
