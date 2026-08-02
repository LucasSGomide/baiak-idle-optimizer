# 32 — Controlled respec A/B runs

Tasks for [roadmap 32](../../roadmap/32-controlled-respec-ab-runs.md).

[Roadmap 34](../../roadmap/34-capture-recording-hygiene.md) has shipped, so runs are now recordable:
a capture carries a name and links a snapshot at each boundary. Tasks 01, 02 and 04 are
implementable against existing data; task 03 is the one that needs real pairs.

**Captures 11 and 12 (`Tactics On` / `Tactics Off`, hunt 45, 2026-07-31 21:56 and 22:07) are the
first comparable pair**: distinct start snapshots (17 and 18) differing in exactly one node
(`p_tactics` 3 vs 0), same hunt, same roster, same paladin level (268), both homogeneous, 13 waves
each. Every earlier labelled attempt is unusable — see the protocol below.

Runs still to do: `atkPct` vs `dmg_holy`, `critChance` vs `atkPct`,
`attackSpeedPct` vs `atkPct`, and Double Shot I on vs off. `special_tactics` 3 vs 0 is recorded.
`special_gift_of_life` needs no run — task 04 derives it from captures already recorded.

## Recording protocol

**A respec is invisible to `characters.list` until the game tab is hard-reloaded.** The game holds
the talent tree in the live session and only writes it back where the API can read it on reconnect;
this is not an HTTP cache (`cf-cache-status: DYNAMIC`, no `cache-control` on the response), so there
is nothing to fix on our side. Skipping the reload means `POST /captures/recording`'s start-of-run
snapshot dedupes against the *old* build and the run records the wrong independent variable.

The order that works: respec → hard-reload the tab → `make character-snapshot` → confirm a new
`character_snapshot` row was **created** (a refreshed `captured_at` on an existing row means the
respec did not register) → start the recording.

Captures 5–10 were all lost to this. Captures 7–10 carry labels asserting a `p_tactics` difference
that no snapshot backs: all four link the same snapshot trio, because the only two paladin builds on
record either side of them were created at 15:59 and 16:00 that day. Task 02 exists to refuse
exactly this pair rather than report a difference and attribute it to the wrong cause.

Two hazards this surfaced, both for task 02 to handle rather than the operator:

- `character_snapshot.captured_at` is **overwritten** on dedupe
  (`character-snapshot.drizzle.repository.ts:158`), so a snapshot's timestamp can drift later than
  the captures that name it as their start. Comparability must not be derived from `captured_at`
  ordering; `created_at` is the stable instant.
- The party levels faster than the experiment runs (three levels in three hours here). Requiring
  *equal* level at both start snapshots will reject otherwise sound pairs — a tolerance is the
  workable rule, and it needs agreeing before criterion 4 of task 02 is written to equality.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-homogeneous-segment-damage-rate.md) | Homogeneous-segment damage rate | back-end | — | 8/8 | done |
| [02](02-run-pair-comparison.md) | Run-pair comparison | back-end | 01 | 9/9 | done |
| [03](03-stat-weight-calibration.md) | Stat weight calibration | back-end | 02 | 11/11 | done |
| [04](04-death-frequency.md) | Death frequency | back-end | 01, [39](../../roadmap/39-collect-death-measurement.md) | 0/7 | **blocked** |

**Task 04 is blocked and its premise is disproven** — `hp = 0` on a `taken` event is a mana shield
absorbing a hit, not a character dropping, and no party death is recorded anywhere. See the banner in
that file; [roadmap 39](../../roadmap/39-collect-death-measurement.md) owns collecting the signal.
