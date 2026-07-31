# 02 — Run-pair comparison

**Roadmap:** [32](../../roadmap/32-controlled-respec-ab-runs.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The experiment is a *pair*: two captures identical in every respect except one talent node. The
  whole value of the item rests on that "identical in every respect" being **checked**, not assumed.
- The first attempt failed exactly there. Captures 5 and 6 both link `start_snapshot_id = 4`, taken
  13 hours before either run, so the respec between them is invisible. A comparison that trusted the
  operator would have reported a difference and attributed it to the wrong cause.
- So comparability is the deliverable, and the damage delta is almost a by-product: refuse to compare
  a pair that does not differ in exactly one node, name what disqualified it, and the item becomes
  self-policing.
- Roadmap 34 makes a labelled pair recordable. This task makes one *checkable*.

## Technical details
- **Back-end** — a read over two capture ids producing: a comparability verdict, the node that
  differs, and the per-element damage-rate delta from task 01's segment rates.
- **Back-end** — comparability requires all of: same hunt, same character set (`capture_member`),
  same game snapshot, and talent allocations differing in **exactly one** node. Each failure is
  reported as its own named reason — one verdict listing every problem, not the first one found.
- **Back-end** — a level difference **warns, it does not refuse** (agreed 2026-07-31). The party
  gained three levels in three hours, so equality would reject pairs recorded twenty minutes apart
  that are otherwise sound. The verdict always carries the observed per-character gap; whether it
  matters is the operator's call, and the number is what lets them make it.
- **Back-end** — never order or bracket snapshots by `captured_at`: it is overwritten on dedupe
  (`character-snapshot.drizzle.repository.ts:158`) and can drift later than the captures that name
  the snapshot as their start. `created_at` is the stable instant.
- **Back-end** — a pair whose two captures link the *same* `start_snapshot_id` is not comparable.
  That is the observed failure and it must be its own named reason, not folded into "no node
  differs".
- **Back-end** — the delta is reported per element and per character, plus a ratio and a confidence
  interval derived from the two segments' event counts. A 2.8-minute segment and a 10-minute one
  produce a wide interval, and that must be visible rather than averaged away.
- **Back-end** — the differing node and its rank change are reported, since that is the independent
  variable every later calibration keys on.
- **Back-end** — throw the built-in `@nestjs/common` exceptions; no custom error type
  (non-negotiable 5).
- **Back-end** — the comparison is derived on request and never stored; nothing here is a write path.

## Acceptance criteria
- [x] `(unit)` a pair differing in exactly one talent node is comparable
- [x] `(unit)` a pair on different hunts is not comparable, and the verdict names the hunt mismatch
- [x] `(unit)` a pair with different character sets is not comparable, and the verdict names it
- [x] `(unit)` a pair whose two captures share one `start_snapshot_id` is not comparable, with its
      own named reason distinct from "no node differs"
- [x] `(unit)` a pair differing in two or more nodes is not comparable, and the verdict names every
      differing node
- [x] `(unit)` a verdict with several problems lists all of them, not just the first
- [x] `(integration)` a comparable pair returns the per-element damage-rate delta and the differing
      node with its rank change
- [x] `(unit)` the confidence interval widens as the smaller segment's event count falls
- [x] `(integration)` requesting a comparison for an unknown capture id raises a built-in
      `NotFoundException`

## References
- `packages/api/src/config/database/schemas/capture.schema.ts` — `start_snapshot_id`,
  `end_snapshot_id`, `hunt_id`, `game_snapshot_id`.
- `packages/api/src/config/database/schemas/talent-node.schema.ts` — `snapshot_talent` is
  `(snapshot_id, node_id, rank)`; the allocation diff is a join over it.
- `packages/api/src/application/read/project-respec.use-case.ts` — already diffs two allocations and
  prices the difference; reuse the domain value object, do not import the use case (gotcha #4).
- `docs/roadmap/03-character-snapshots.md` — snapshots dedupe on `build_hash`, which is why two runs
  with no build change legitimately share a snapshot id and why that must be a named reason.
- Observed 2026-07-31: captures 5 and 6, both `start_snapshot_id = 4`; captures 7–10, all four
  `start_snapshot_id = 10` despite labels asserting a `p_tactics` difference — the exact case
  criterion 4 covers, and it has now happened twice.
- Observed 2026-07-31: captures 11 and 12 are the comparable pair to develop against — snapshots 17
  and 18, `p_tactics` 3 vs 0, hunt 45, roster {1,2,3}, paladin level 268 on both sides.
- `docs/architecture-api.md`, Read path.

## Implement with
`/api-feature`
