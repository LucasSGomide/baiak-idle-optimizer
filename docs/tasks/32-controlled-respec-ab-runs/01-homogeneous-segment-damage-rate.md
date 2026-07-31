# 01 — Homogeneous-segment damage rate

**Roadmap:** [32](../../roadmap/32-controlled-respec-ab-runs.md) · **Scope:** back-end · **Depends on:** —

## Context
- Every A/B comparison divides recorded damage by time. That figure is meaningless over a whole
  capture, because a capture stops being one experiment the moment anything about the character
  changes.
- The pipeline already detects this: `capture.is_heterogeneous` and `capture.heterogeneous_at` are
  set when a `levelup` (or another change) lands mid-recording. Nothing reads them.
- It is not a rare case. Captures 5 and 6 (Draken, 2026-07-31) both went heterogeneous on `levelup`
  within six minutes of a ten-minute run, leaving 2.8 and 5.6 usable minutes.
- This slice produces the per-element damage rate over a capture's **homogeneous segment only** —
  the input every later task divides. It ships alone: it is a useful read on its own capture even
  before any pair exists.

## Technical details
- **Back-end** — a read over one capture: waves whose events fall strictly before
  `heterogeneous_at` (or the whole capture when it is null), aggregated to damage per second per
  element per character.
- **Back-end** — the segment's own duration is `min(ended_at, heterogeneous_at) − started_at`, not
  the capture's declared duration. Dividing by the wrong denominator is the entire failure mode.
- **Back-end** — report the segment duration and the discarded share alongside the rates. A rate
  derived from 2.8 of 10 minutes has to say so; a caller cannot judge the sample otherwise.
- **Back-end** — `dealt` events only. `taken`, `potion`, `healSelf` and `healOther` are not output.
- **Back-end** — an absent `amount` stays absent and is never coerced to zero
  (`combat-event.entity.ts` enforces the absent-vs-zero distinction by typing).
- **Back-end** — bespoke read shape, so it is a DAO, read-only, never a repository method
  (non-negotiable 7).
- **Back-end** — a capture whose homogeneous segment is empty is an error the caller can act on, not
  a zero rate.

## Acceptance criteria
- [x] `(integration)` a capture with `heterogeneous_at` set excludes every event at or after that
      instant from the aggregate
- [x] `(integration)` a capture with `heterogeneous_at` null aggregates every wave in the capture
- [x] `(integration)` the reported segment duration for a heterogeneous capture is
      `heterogeneous_at − started_at`, not `ended_at − started_at`
- [x] `(unit)` damage per second is the summed `amount` divided by the segment duration, per element
      per character
- [x] `(unit)` a `dealt` event with a null `amount` is excluded from the sum rather than counted as
      zero
- [x] `(unit)` `taken`, `potion`, `healSelf` and `healOther` events never contribute to the rate
- [x] `(unit)` the result reports the discarded share of the capture's wall-clock duration
- [x] `(integration)` a capture whose homogeneous segment contains no `dealt` event raises rather
      than returning zero

## References
- `packages/api/src/config/database/schemas/capture.schema.ts` — `is_heterogeneous`,
  `heterogeneity_reason`, `heterogeneous_at`.
- `packages/api/src/domain/entity/combat-event.entity.ts` — the absent-vs-zero rule, and the note
  that `hp` is the acting character's, never the foe's.
- `docs/roadmap/05-combat-analytics.md` — the existing aggregation this must not duplicate.
- `docs/architecture-api.md`, Read path — DAO versus repository.
- `docs/gotchas.md` #2 — any exposed enum needs an explicit shared `enumName`.
- Observed 2026-07-31: `dealt` events carry `amount` and never `hp`; 5,541 across captures 5–6.

## Implement with
`/api-feature`
