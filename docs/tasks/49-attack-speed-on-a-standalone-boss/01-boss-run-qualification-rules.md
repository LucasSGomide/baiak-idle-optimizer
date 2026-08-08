# 01 — Boss-run qualification rules, pre-registered

**Roadmap:** [49](../../roadmap/49-attack-speed-on-a-standalone-boss.md) · **Scope:** back-end · **Depends on:** —

## Context
- `stat-weights.md` §*Disqualifying runs* is explicit that **the analysis window must be fixed
  before looking at the data** — at 3–4 runs a side, dropping the first 30s once flipped a result
  from −0.9% to +3.4%. So the boss equivalent of that rule has to exist before the first pull, not
  after the captures are on disk.
- Two thresholds carry over from hunts and neither is defined for a single boss. Segments under
  ~60s are systematically low, not merely noisy — a failed boss pull may end far sooner. And the
  knight losing aggro invalidated two of seventeen hunt runs at a tanking share around 88%; against
  one target with one aggro table, whether that number means the same thing is unknown.
- Making it a tool output rather than a paragraph is the point: a rule that is applied by eye after
  the fact is not pre-registered. The report is what task 03 records per run and what task 04 is
  allowed to pool.
- Disqualified runs must still appear in the report, named, with their reason. A run that silently
  vanishes from a pooled average is the failure mode the hunt experiments already hit.

## Technical details
- **Back-end** — a re-runnable CLI over boss captures reporting, per capture: homogeneous segment
  seconds (`min(ended_at, heterogeneous_at) − started_at`, never the declared duration), the
  knight's share of party damage taken, `emptyTickShare`, boss hits, and a pass/fail with a reason.
- **Back-end** — thresholds are named constants in one place, not literals at a call site. The
  boss floor for segment length and the tanking-share floor are decisions recorded in code and in
  the docs, and changing one later must be a visible diff.
- **Back-end** — read through the existing `segment-damage` DAO's `taken` split and the
  `attack-reconciliation` DAO before adding a third; a DAO is read-only and speaks its own shape
  (non-negotiable 7).
- **Back-end** — no `console.*`; construct `new Logger(X.name)` and pass the report as a structured
  object (non-negotiable 6).
- **Docs** — a boss addendum under `stat-weights.md` §*Disqualifying runs*, stating both thresholds
  and the date they were fixed, before any run is recorded.

## Acceptance criteria
- [x] `(unit)` a capture whose homogeneous segment is under the boss floor is reported as
      disqualified, carrying the reason and the measured seconds
- [x] `(unit)` a capture whose knight tanking share falls below the threshold is disqualified, and
      one exactly at the threshold is not
- [x] `(unit)` every capture id asked for appears in the report, disqualified ones included
- [x] `(unit)` the segment is computed from `heterogeneous_at` when it is set, and from `ended_at`
      when it is null
- [x] `(integration)` the DAO returns segment seconds and the party damage-taken split for a
      `boss_run` capture, counting its synthetic boss phase
- [x] `(integration)` a capture id no capture carries yields no row rather than throwing
- [x] `(manual)` `stat-weights.md` §*Disqualifying runs* carries the boss addendum with both
      thresholds, committed before task 03 records anything

## References
- `docs/knowledge-base/stat-weights.md` §*Disqualifying runs* — the 60s floor, the ~88% tanking
  share, and why the window is fixed in advance.
- `docs/knowledge-base/stat-weights.md` §*Method* — the homogeneous-segment definition.
- `packages/api/src/application/dao/segment-damage.dao.ts` — the existing `taken` split.
- `packages/api/src/entry-point/cli/reconcile-attack-ticks.cli.ts` — the shape a measurement CLI
  takes here, and its Makefile target.
- `docs/architecture-api.md`, `docs/naming.md` — the suffix list is closed (non-negotiable 8).
- `docs/gotchas.md` #4 — a use case never imports another use case.

## Implement with
`/api-feature`
