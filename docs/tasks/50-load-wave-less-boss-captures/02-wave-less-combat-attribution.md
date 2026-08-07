# 02 — Wave-less combat attribution via a synthetic phase

**Roadmap:** [50](../../roadmap/50-load-wave-less-boss-captures.md) · **Scope:** back-end · **Depends on:** 01

## Context
- This is the slice that stops the data being thrown away. The raw NDJSON holds 8,786 combat entries
  and 2,533 `fx.atk` ticks across captures 68–71; the database holds 1,103 events and 205 ticks, and
  **not one of them is a hit on the boss**. Rupture (1,375 boss hits) and Vladrukh (1,360) loaded as
  literally zero events.
- The cause is the wave model, not the recording. Boss mode announces no waves, combat is attributed
  by `waveAt()`, and an entry matching no wave is counted into `noWave` and dropped —
  `capture.aggregate.ts:97` already reports this happening. `combat_event.wave_id` and
  `attack_tick.wave_id` are both `not null`, so there is nowhere for a wave-less event to go.
- Measured 2026-08-06, `.captures/` against the database:

  | capture | entries on disk | events loaded | `fx.atk` on disk | ticks loaded |
  |---|---|---|---|---|
  | 68 Rupture | 2,423 | 0 | 717 | 0 |
  | 69 Solid Frozen Horror | 573 | 78 | 241 | 31 |
  | 70 Vladrukh | 2,029 | 0 | 706 | 0 |
  | 71 Ratmiral Blackwhiskers | 3,761 | 1,025 | 869 | 174 |

- Capture 71 additionally holds 664 Cobra entries, which are the only ones that loaded. Splitting a
  mixed file into two encounters is out of scope here and stays with roadmap 12; under this task the
  synthetic phase covers both.

## Technical details
- **Database** — the wave-less case needs a home for its combat. Prefer one synthetic phase row per
  boss capture over making `wave_id` nullable: every read in the repo joins through a wave, and a
  nullable FK makes each of them silently incomplete instead of loudly wrong.
- **Back-end** — `is_boss` on the synthetic phase must **not** be reused. It means "wave 10 of 10 of
  a hunt stage" everywhere today (`wave_capture_boss_idx`, every report split), and overloading it
  would silently fold standalone bosses into every existing boss/trash average.
- **Back-end** — `Capture.waveAt()` gains the boss case. Keep `noWave` counting real drops; a boss
  capture must come back with `noWave: 0`, and that is the assertion that proves the fix.
- **Back-end** — the synthetic phase needs a `started_at` and an `ended_at`, since every rate divides
  by that segment. Check first whether `autobossstate {until, list, running, pos, kills, deaths}`
  appears in the 1.3.0 files (doc 12 names it as the boss-session frame); if it does, it is the
  source. If it does not, bound the phase by the first and last combat entry and say so in the code.
- **Userscript** — none. Every frame needed is already recorded at version 1.3.0; this is entirely a
  loader gap. Do not touch `tools/socket-capture/`, and do not require a re-recording.
- **Back-end** — the synthetic phase is created by the loader for a `boss_run` capture only. A hunt
  capture's wave-cutting is unchanged, and `noWave` must keep counting drops there.

## Acceptance criteria
- [x] `(unit)` `waveAt()` on a boss-run capture returns the synthetic phase for an entry at any
      timestamp inside the capture
- [x] `(unit)` aggregating a boss-run capture reports `noWave: 0`
- [x] `(unit)` aggregating a hunt capture still counts entries outside every wave into `noWave`
- [x] `(unit)` the synthetic phase is created with `is_boss` false, so no existing report split
      picks it up
- [x] `(unit)` the synthetic phase's `started_at`/`ended_at` bound the capture's combat entries when
      no boss-session frame is present
- [x] `(integration)` loading capture 68's file persists 2,423 combat events and 717 attack ticks,
      all pointing at the one synthetic phase — proven on a fixture reproducing 68's frames, since
      the real file is gitignored; the counts against the file itself are task 04's
- [x] `(integration)` `wave_capture_boss_idx` returns no synthetic phase for a boss-run capture

## References
- `packages/api/src/domain/aggregate/capture.aggregate.ts:97` — `noWave`, the counter that has been
  reporting this loss all along.
- `packages/api/src/domain/aggregate/capture.aggregate.ts:154` — `waveAt()` and the wave-cutting
  rule, which assumes announcements exist.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `combat_event.wave_id` and
  `attack_tick.wave_id`, both `not null`; `wave.is_boss` and `wave_capture_boss_idx`.
- `docs/roadmap/12-boss-run-support.md` — `autobossstate` as the boss-session frame.
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.
- [docs/architecture-api.md](../../architecture-api.md).

## Implement with
`/api-feature`
