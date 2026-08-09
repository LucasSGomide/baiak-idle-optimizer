# 02 — Hunt-level capture aggregation DAO

**Roadmap:** [24](../../roadmap/24-ai-build-suggestion-foundation.md) · **Scope:** back-end · **Depends on:** —

## Context
- Combat analytics today are **per capture** (`capture-report.dao.ts`). The prompt needs the same
  numbers rolled up across *every* capture recorded in the selected hunt — one recording is a few
  minutes of one party's luck, and a suggestion built on it would be advice about noise.
- The roll-up is a bespoke read shape with no domain identity of its own, so it is a DAO and not a
  repository, and it is read-only (non-negotiable #7).
- It lands independently of the model call because it is the one part of the prompt that is real
  analytics rather than reference data. It can be checked against the existing per-capture report
  by hand, before any of it reaches a prompt.
- Aggregating means deciding what happens to captures that should not be pooled. The boss-run work
  already established that a run silently vanishing from an average is the failure mode to avoid —
  so disqualified or heterogeneous captures are reported, named, not dropped in silence.

## Technical details
- **Back-end** — a read-only DAO returning, for one hunt: the captures pooled, the per-vocation
  damage and damage-taken split, and the derived rates the per-capture report already computes.
- **Back-end** — the response states which captures were pooled and which were excluded with a
  reason, rather than returning a bare aggregate.
- **Back-end** — weight by homogeneous segment seconds, not by capture count; a 30-second capture
  and a 10-minute one are not one vote each.
- **Back-end** — read the existing `capture-report.dao.ts` and `segment-damage.dao.ts` before
  adding a third overlapping query; extend or compose rather than duplicating the split logic.
- **Back-end** — a `.mock.ts` alongside the DAO, matching the convention every other DAO here
  follows, so tasks 04 and 05 can be tested without Postgres.
- **Back-end** — no `console.*`; `new Logger(X.name)` with structured context (non-negotiable #6).

## Acceptance criteria
- [ ] `(integration)` a hunt with three captures returns one aggregate covering all three
- [ ] `(integration)` the aggregate weights by homogeneous segment seconds — two captures of very
      unequal length do not contribute equally
- [ ] `(integration)` an excluded capture appears in the response with its reason rather than being
      omitted
- [ ] `(integration)` a hunt with no captures returns an empty aggregate rather than throwing
- [ ] `(integration)` for a hunt holding exactly one capture, the pooled figures match what
      `capture-report.dao.ts` reports for that capture
- [ ] `(unit)` the DAO exposes no write method — it is read-only (non-negotiable #7)

## References
- `packages/api/src/application/dao/capture-report.dao.ts` — per-capture today; this roll-up is new.
- `packages/api/src/application/dao/segment-damage.dao.ts` — the existing `taken` split.
- `packages/api/src/application/dao/*.mock.ts` — the mock convention to follow.
- `docs/knowledge-base/stat-weights.md` §*Method* — the homogeneous-segment definition used for
  weighting.
- Non-negotiable #6 (`new Logger(X.name)`), #7 (DAO for bespoke read shapes, read-only).
- `docs/architecture-api.md` — layer rules, enforced by `packages/api/.oxlintrc.json`.

## Implement with
`/api-feature`
