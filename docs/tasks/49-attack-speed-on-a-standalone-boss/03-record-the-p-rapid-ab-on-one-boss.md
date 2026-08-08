# 03 — Record and load the `p_rapid` A/B against one boss

**Roadmap:** [49](../../roadmap/49-attack-speed-on-a-standalone-boss.md) · **Scope:** back-end · **Depends on:** 01, 02

## Context
- The measurement needs data that does not exist. Trying to answer it from boss *waves* inside hunt
  captures failed: 8 waves on one arm and 4 on the other, and the two measures disagree in sign. A
  standalone boss run is minutes of single-target data per file — capture 68 alone holds 717 attack
  ticks against Rupture, more than either arm of the whole `p_rapid` experiment.
- A standalone boss changes two things at once, which is why it is the useful test. One target with
  a large HP pool, so nothing runs out to hit; and a fight long enough that the spell rotation and
  the basic attack can be told apart by their cadences.
- This slice records and loads. It reads no damage numbers — every run is judged only by task 01's
  qualification report, before any arm is compared. That ordering is the pre-registration.
- **Boss availability may block the design.** Doc 12 records `autobossstate {until, list, running,
  pos, kills, deaths}` and a token-gated `boss.activeFor`, so boss runs appear session- and
  timer-bound. Whether the same boss can be fought four times a side, close enough together for the
  controls to hold, is unknown and decides whether this is runnable at all. If it is not, stop and
  record what the gate actually is rather than substituting a different boss mid-experiment.

## Technical details
- **Recording** — an A/B on `p_rapid` 10 vs 1, exactly as §4 ran it, against the same boss. Follow
  the recording protocol in `stat-weights.md`: respec → **hard-reload the tab** → `make
  character-snapshot` → confirm a new `character_snapshot` row was created → record.
- **Recording** — the paladin is the subject and the knight and druid are the controls; their
  builds must be byte-identical across both arms, as they were for §4. A control that moves is how
  §3 was revised down by a fifth.
- **Recording** — four qualifying runs a side is the target, matching every other experiment in the
  record. A run that fails task 01's report is excluded and named, not re-labelled.
- **Docs** — `docs/knowledge-base/boss-runs/` gains one file per loaded run, as the existing boss
  captures already do, and `stat-weights.md` §*Data index* gains the experiment row.

## Acceptance criteria
- [ ] `(manual)` for each arm: respec → hard-reload → `make character-snapshot` → a **new**
      `character_snapshot` row was created, not a refreshed `captured_at` on an existing one
- [ ] `(integration)` every recorded capture loads as `kind = boss_run`, with `noWave = 0` and
      non-zero `dealt` events against the boss
- [ ] `(integration)` the two arms differ in exactly one talent node on the paladin and in none on
      the knight or the druid
- [ ] `(manual)` task 01's qualification report is recorded for every run, and disqualified runs
      are named with their reason before any damage number is read
- [ ] `(manual)` a `make db-dump` was taken before the first load, and no `make db-reset` or
      `docker compose down -v` was run at any point
- [ ] `(manual)` `docs/knowledge-base/boss-runs/` holds one file per loaded run and
      `stat-weights.md` §*Data index* carries the experiment row with both arms' capture ids

## References
- `docs/knowledge-base/stat-weights.md` §*Recording protocol* — the hard-reload step, without which
  the run records the wrong independent variable.
- `docs/knowledge-base/stat-weights.md` §*Method* — comparability: one differing node across all
  three characters, same roster, same `game_snapshot_id`, two distinct start snapshots.
- `docs/knowledge-base/stat-weights.md` §*Data index* — the table this experiment joins.
- `docs/roadmap/50-load-wave-less-boss-captures.md` — the ingest this depends on, `capture.kind`,
  the synthetic phase and `capture:reload`.
- `docs/knowledge-base/wiki/12-*` — `autobossstate` and `boss.activeFor`, the availability gate.
- `Makefile` — `character-snapshot`, `capture-reload`.
- CLAUDE.md, *The local database holds irreplaceable data* — take a `make db-dump` before loading;
  never `make db-reset`.

## Implement with
`/api-feature`
