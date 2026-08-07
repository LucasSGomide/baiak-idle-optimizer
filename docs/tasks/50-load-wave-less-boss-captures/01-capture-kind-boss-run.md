# 01 — `capture.kind` and boss-run inference at load

**Roadmap:** [50](../../roadmap/50-load-wave-less-boss-captures.md) · **Scope:** back-end · **Depends on:** —

## Context
- Four standalone boss runs (captures 68–71) are in the database with the wrong shape: each one is
  recorded as an ordinary hunt, and each carries a `hunt` (`Cobras`) that belongs to the ordinary
  hunt the player walked back into after the fight, not to the boss.
- Nothing in the model currently distinguishes a boss run from a hunt, so no later slice can branch
  on it. This task adds that distinction and nothing else — combat attribution is task 02, and a
  boss capture still loads zero combat events after this task.
- The operator must never be asked to classify a file. The two facts that separate the kinds are
  already on the wire: a hunt announces waves, a boss run does not; a boss run carries boss frames.

## Technical details
- **Database** — `capture.kind` as `hunt | boss_run`, matching doc 12's proposal but stopping at the
  two kinds that exist. Existing rows migrate to `hunt`.
- **Database** — the enum needs an explicit `enumName` shared across every usage (non-negotiable 3,
  gotcha #2), since `kind` is exposed on the capture read model.
- **Back-end** — inferred at load from the absence of wave announcements plus the presence of boss
  frames; never asked of the operator, who should not have to classify a file.
- **Back-end** — the hunt attached to a boss capture is wrong and should be null, not guessed.
  Captures 68–71 all carry `Cobras` because the wave announcements around the fight belong to the
  hunt the player returned to. A boss run has no hunt. `capture.hunt_id` becomes nullable.
- **Back-end** — inference lives on the capture aggregate, not in the loader command: it is a rule
  about what the frames mean, and the aggregate already owns the frame-to-wave rules.
- **Back-end** — `parseCombatlog` returns `[]` on an unrecognised `k`; keep that skip-never-fail
  property. An unclassifiable file loads as `hunt`, never throws.

## Acceptance criteria
- [x] `(unit)` a frame set with wave announcements infers `kind: 'hunt'`
- [x] `(unit)` a frame set with no wave announcements and boss frames present infers `kind: 'boss_run'`
- [x] `(unit)` a boss-run capture is built with a null hunt, even when wave announcements naming a
      hunt appear after the fight
- [x] `(integration)` the migration adds `capture.kind` with every pre-existing row set to `hunt`
      and leaves `hunt_id` populated on them
- [x] `(integration)` loading capture 68's file persists `kind = 'boss_run'` and `hunt_id = null`
- [x] `(integration)` the migration creates exactly one named pg enum type for capture kind, and
      every column storing it references that same type (gotcha #2)
- [x] `(unit)` the capture domain object exposes `kind` and a nullable hunt without importing the
      Drizzle schema; the mapper is what crosses the boundary (gotcha #3)

## References
- `packages/api/src/domain/aggregate/capture.aggregate.ts` — the aggregate that owns frame rules.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `capture`, and `wave.is_boss` /
  `wave_capture_boss_idx`, which this task must not touch.
- `packages/api/src/application/write/capture-frame.mapper.ts` — `parseCombatlog` returning `[]` on
  an unrecognised `k`, the skip-never-fail property to preserve.
- `docs/roadmap/12-boss-run-support.md:27` — proposes the `boss_run` kind and notes "waves may not
  apply".
- `docs/gotchas.md` #2 (`enumName`) and #3 (domain objects never import Drizzle schemas).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
