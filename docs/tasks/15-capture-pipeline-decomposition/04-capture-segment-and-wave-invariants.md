# 04 — Capture.segment() and wave invariants

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 01

## Context
- `wave-segmentation.util.ts` builds the wave list outside the aggregate that owns it, so
  `Capture.create` accepts overlapping or non-monotonic waves that nothing checks today.
- Every attribution step keys off `waveAt()`, so the wave list has to be trustworthy before task 05
  moves attribution inside.

## Technical details
- **Back-end** — `wave-segmentation.util.ts` becomes `Capture.segment()`; `Capture.create` then
  rejects overlapping or non-monotonic waves, which nothing checks today.
- **Back-end** — `domain/aggregate/capture.aggregate.ts` already validates the sha256 shape and
  `endedAt >= startedAt`, and has `waveAt()`. The domain is not empty here — it is missing the
  ingestion rules specifically, so extend the existing validation rather than adding a parallel one.
- **Back-end** — `waveAt()` keeps returning undefined before the first announced wave. Events from
  before the first `log` frame belong to no wave and are dropped by the caller; attaching them to
  wave 1 would silently inflate it.
- **Back-end** — a capture that announced no waves stays loadable and stays warned about; it is a
  short capture, not a corrupt one.
- **Back-end** — encapsulation is the payoff, not getters: segmentation is behaviour on `Capture`,
  not a builder the use case drives.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` `Capture.segment()` cuts the same waves from the same frames that
      `wave-segmentation.util.ts` produced for the reference capture
- [x] `(unit)` `Capture.create` rejects two waves whose windows overlap
- [x] `(unit)` `Capture.create` rejects waves whose start times are not monotonically increasing
- [x] `(unit)` `Capture.create` still rejects a malformed sha256 and an `endedAt` before `startedAt`
- [x] `(unit)` `waveAt()` returns undefined for an instant before the first announced wave and the
      containing wave otherwise
- [x] `(unit)` a capture with no announced waves is created successfully and logs a warning
- [x] `(unit)` `wave-segmentation.util.ts` is gone and `domain/` imports no Drizzle schema
      (gotcha #3)

## References
- `application/write/wave-segmentation.util.ts` — the 61 lines being absorbed.
- `domain/aggregate/capture.aggregate.ts` — existing sha256 / `endedAt` validation and `waveAt()`.
- `domain/entity/wave.entity.ts` — `contains()`, which `waveAt()` is built on.
- [docs/gotchas.md](../../gotchas.md) #3 — the domain never mirrors the DB schema.
- Anemic-vs-rich guidance —
  https://milanjovanovic.tech/blog/refactoring-from-an-anemic-domain-model-to-a-rich-domain-model

## Implement with
`/api-feature`
