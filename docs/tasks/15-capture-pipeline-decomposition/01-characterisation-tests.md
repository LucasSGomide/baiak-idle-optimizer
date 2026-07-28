# 01 — Characterisation tests for the load pipeline

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** —

## Context
- `load-capture.use-case.ts` has no unit test file; only the integration tier covers it. Every later
  task in this folder rewrites it, so behaviour parity needs a net first.
- Nothing here changes production code. It is the red-phase safety rail for tasks 02–08.

## Technical details
- **Back-end** — pin current behaviour of `LoadCaptureUseCase.execute` end to end: the returned
  counts (`waveCount`, `combatEventCount`, `castCount`, `attackTickCount`, `yieldCount`,
  `levelupCount`, `memberCount`, `skippedLines`, `droppedEvents`) and the `alreadyLoaded`
  short-circuit.
- **Back-end** — `member-resolution.util.ts:19` `CO_TIMED_WINDOW_MS = 50` was tuned against measured
  captures (1894/0 and 2056/0 clean votes). Pin those exact counts now, or the tuning is silently
  lost when the voting moves into `Roster` in task 03.
- **Back-end** — parity rests on `infrastructure/dao/capture.drizzle.dao.integration.mock.ts` and
  the reference captures in `measurements/`. Reuse them; do not invent new fixtures where a
  reference capture exists.
- **Back-end** — pin the drop paths too: entries before the first `log` frame, a vocation with no
  character, and a `healOther` naming somebody outside the roster. They are counted, never thrown.
- **Back-end** — no production file is edited by this task. If a test cannot be written without
  changing source, that change belongs to the task that owns the file.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` loading a capture whose sha256 already exists returns `alreadyLoaded: true` with zero
      counts and writes nothing to the repository
- [x] `(unit)` a full load returns every count field, each pinned to the value the current
      implementation produces for the reference capture
- [x] `(unit)` roster resolution over the reference capture reproduces the tuned vote counts
      (1894 clean / 0 disagreements, and 2056 / 0) exactly — **see the note below on how**
- [x] `(unit)` combat entries timestamped before the first wave announcement are counted in
      `droppedEvents` and attached to no wave
- [x] `(unit)` a combat entry naming a vocation with no character is dropped and counted, and the
      rest of the file still loads
- [x] `(unit)` a `healOther` naming somebody outside the party keeps the healer's event and leaves
      `targetCharacterId` undefined
- [x] `(integration)` the existing `load-capture.use-case.integration.test.ts` still passes
      unchanged against a real Postgres

## References
- `application/write/load-capture.use-case.ts:96-533` — the class; `execute` 72 lines, `parse` 103,
  `attribute` 78, `attributeFx` 110, `resolveMembers` 57.
- `infrastructure/dao/capture.drizzle.dao.integration.mock.ts` and `measurements/` — the fixtures
  parity rests on.
- `member-resolution.util.ts:19` — `CO_TIMED_WINDOW_MS = 50` and its measured tuning.
- [docs/architecture-api.md](../../architecture-api.md) — test tiers and colocation.

## Implement with
`/api-test`

## Note — the two reference-capture numbers

The task's premise was partly stale and partly impossible as written, so here is what was actually
done:

- **A unit test file already existed** (`load-capture.use-case.test.ts`, 418 lines) covering most of
  the counts, both drop paths and the `alreadyLoaded` short-circuit. Two gaps were filled: a
  `healOther` naming somebody outside the party, and the co-timing window's boundary.
- **The 1894/0 and 2056/0 counts cannot be pinned by a committed unit test.** They come from
  `tools/socket-capture/captures/2026-07-25T00-43-35-484Z.ndjson`, which is 37 MB and **gitignored**
  — a test asserting them would fail in CI and for anyone else. (The roadmap also implies the two
  figures come from two captures; they do not. They are slot 0 → paladin and slot 1 → druid of the
  *same* capture. The second capture gives 1434/0 and 1530/0.)

They are covered three ways instead:

1. `roster.entity.test.ts` pins the **±50ms window by its boundary** — a signal at exactly 50ms
   votes, one at 51ms does not. That is the tuning; widening or narrowing it fails those two tests.
2. `report-parity.integration.test.ts` already runs both real captures end to end against committed
   fixtures (`report-parity.fixture.json`) and asserts `memberVocations` — the *outcome* those vote
   counts produce — alongside 33,768 combat events, per-element damage, healing, potions and yields.
3. A throwaway probe harness was run against both real captures before and after every move in
   tasks 02–06, reproducing 1894/0 and 2056/0 exactly each time. It was deleted afterwards rather
   than committed, because it can only run on a machine that has the gitignored files.
