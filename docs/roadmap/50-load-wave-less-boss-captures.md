# 50 — Load wave-less boss captures, and re-load one from its stored file

**Depends on:** — · **Status:** done · **Estimate:** 4

## Context
- **Four standalone boss runs are recorded and almost none of it is in the database.** The raw
  NDJSON holds 8,786 combat entries and 2,533 `fx.atk` ticks across captures 68–71; the database
  holds 1,103 events and 205 ticks, and **not one of them is a hit on the boss**. Rupture (1,375
  boss hits) and Vladrukh (1,360) loaded as literally zero events. What survived in 69 and 71 is the
  ordinary hunt the player walked back into afterwards.
- The cause is the wave model, not the recording. Boss mode announces no waves, combat is attributed
  by `waveAt()`, and an entry matching no wave is counted into `noWave` and dropped —
  `capture.aggregate.ts:97` already reports this happening. `combat_event.wave_id` and
  `attack_tick.wave_id` are both `not null`, so there is nowhere for a wave-less event to go.
- **This discharges roadmap 12's first blocker** ("no standalone boss run has been captured") and
  replaces it with a sharper one. 12 owns boss *modelling* and a planner surface at estimate 6; this
  item is only the ingest, so the data stops being thrown away now rather than when a planner is
  scheduled.
- The four captures are not recoverable by re-loading the folder. CLAUDE.md is explicit: there is no
  re-load command, capture names are supplied at load time and never stored in the file, and
  `.captures/` still holds files whose capture was deleted — so a bulk re-load resurrects them. A
  per-capture, name-preserving re-load is the only safe shape.
- Found while checking whether roadmap 49's boss measurement could be run at all. It cannot, yet.

## Technical Details:
- **Database** — `capture.kind` as `hunt | boss_run`, matching doc 12's proposal but stopping at the
  two kinds that exist. Inferred at load from the absence of wave announcements plus the presence of
  boss frames; never asked of the operator, who should not have to classify a file.
- **Database** — the wave-less case needs a home for its combat. Prefer one synthetic phase row per
  boss capture over making `wave_id` nullable: every read in the repo joins through a wave, and a
  nullable FK makes each of them silently incomplete instead of loudly wrong.
- **Back-end** — `Capture.waveAt()` gains the boss case. Keep `noWave` counting real drops; a boss
  capture must come back with `noWave: 0`, and that is the assertion that proves the fix.
- **Back-end** — `is_boss` on the synthetic phase must **not** be reused. It means "wave 10 of 10 of
  a hunt stage" everywhere today (`wave_capture_boss_idx`, every report split), and overloading it
  would silently fold standalone bosses into every existing boss/trash average.
- **Back-end** — the hunt attached to a boss capture is wrong and should be null, not guessed.
  Captures 68–71 all carry `Cobras` because the wave announcements around the fight belong to the
  hunt the player returned to. A boss run has no hunt.
- **Back-end** — re-load path: `capture:reload <id>`, re-parsing `capture.file_path` and replacing
  only the derived rows. It **must** keep the capture's `id`, `name`, `start_snapshot_id` and
  `end_snapshot_id` — those are the irreplaceable half (CLAUDE.md), and losing a snapshot link to
  fix an event count would be a bad trade.
- **Back-end** — re-load takes one capture id and never a folder. The "bulk re-load resurrects
  deleted captures" trap is the reason, and it is a rule about the command's shape, not a warning in
  its help text.
- **Userscript** — none. Every frame needed is already recorded at version 1.3.0; this is entirely a
  loader gap.
- **Docs** — `docs/knowledge-base/` gains one file per loaded boss run, as hunt captures already do.

### Technical References:
- `packages/api/src/domain/aggregate/capture.aggregate.ts:97` — `noWave`, the counter that has been
  reporting this loss all along.
- `packages/api/src/domain/aggregate/capture.aggregate.ts:154` — `waveAt()` and the wave-cutting
  rule, which assumes announcements exist.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `combat_event.wave_id` and
  `attack_tick.wave_id`, both `not null`; `wave.is_boss` and `wave_capture_boss_idx`.
- Measured 2026-08-06, `.captures/` against the database:

  | capture | entries on disk | events loaded | `fx.atk` on disk | ticks loaded |
  |---|---|---|---|---|
  | 68 Rupture | 2,423 | 0 | 717 | 0 |
  | 69 Solid Frozen Horror | 573 | 78 | 241 | 31 |
  | 70 Vladrukh | 2,029 | 0 | 706 | 0 |
  | 71 Ratmiral Blackwhiskers | 3,761 | 1,025 | 869 | 174 |

- The labels are correct — the boss named in each capture's name is the foe the raw file records.
  Capture 71 additionally holds 664 Cobra entries, which are the only ones that loaded.
- `docs/roadmap/12-boss-run-support.md:58` — the blocker this discharges; :27 already proposes the
  `boss_run` kind and notes "waves may not apply".
- `CLAUDE.md`, *The local database holds irreplaceable data* — why `.captures/` is not a backup and
  why re-load is per-capture.
- `packages/api/src/application/write/capture-frame.mapper.ts` — `parseCombatlog` returning `[]` on
  an unrecognised `k`, the skip-never-fail property to preserve.

## As built
- **The inference rule in Technical Details is wrong about the files.** "Absence of wave
  announcements" is false for all four: every one announces a wave, on the *same millisecond* as the
  kill, because the game returns the player to the hunt they came from the instant the boss dies.
  That announcement is the whole reason they loaded as `Cobras`.
- **A boss-kill `notify` is not a boss-run signal on its own** — hunt captures carry one for every
  stage boss. What separates them is the name: the stage variant is its monster plus `" Boss"`
  (`Draken Warmaster Boss`), a standalone boss is named outright. Checked against all 95 files in
  `.captures/`: 8 suffixed names, 4 unsuffixed, no overlap. The rule that ships is that name shape
  **plus** the kill landing at or before the first announcement, and it classifies exactly the four.
- **`autobossstate` is in none of the four files** at userscript 1.3.0, so the blocker's fallback was
  needed — but the kill `notify` turned out to be better than the last combat entry, because the file
  states the instant outright rather than having it inferred.
- **A boss capture is not wave-less throughout, and its announced waves had to be kept.** 69 and 71
  run on into the hunt after the kill — 52 and 494 further combat frames — and those waves already
  held real combat. They stay waves; only the *capture's* hunt is dropped. The plan's "a boss run has
  no hunt" is right about the row and wrong about the waves.
- **`is_boss = false` on the phase has a consequence the plan did not name.** The `capture_stat`
  rollup splits on that flag, so a standalone boss's damage now reports under the `trash` segment.
  That is still better than overloading `is_boss`, but it means the segment split is meaningless for
  a `boss_run` and a reader has to branch on `capture.kind`. Handed to 12.
- **Re-load never recomputes the snapshot links.** The plan only required preserving them; not
  re-deciding them at all is simpler and strictly safer, and it is correct because the file's window
  has not moved. It also let the re-load skip the whole snapshot-bracketing path.
- **Two commands reading one file forced the parse out of the use case.** `readCapture` now lives in
  `capture-frame.mapper.ts` (docs/naming.md: parsing a wire format *is* mapping), with attribution in
  a shared `.util.ts` — otherwise the re-load could only have been a second copy of the loader, and
  the two could have disagreed about what a file means.
- **The synthetic phase is `cycle = 0, wave_no = 0`.** Announcements are 1-based, so the sentinel
  cannot collide on `(capture_id, cycle, wave_no)` — which matters precisely because 69 and 71 do
  announce waves.
- **`docs/knowledge-base/` had no capture notes to follow.** Item 45 retired `measurements/`, so
  "as hunt captures already do" described a folder that no longer exists. The four went to
  `docs/knowledge-base/boss-runs/` with a README carrying the conventions that do apply.
- Two incidental fixes on the way: a repository integration assertion that expected `undefined` from
  a column storing `null` and had been failing on `main`, and an ENOENT check that has to match on
  shape — under Jest's per-file realm, `instanceof Error` is false for an error raised in Node core.

## Blockers:
- ~~**What ends a boss run is unknown.**~~ Resolved. `autobossstate` is in none of the four files at
  userscript 1.3.0, so the fallback was needed — but the boss-kill `notify` frame beat it: the file
  states the instant outright. The synthetic phase ends there.
- ~~**Capture 71 is two encounters in one file**~~ — still true, still not modelled here. It loads as
  one `boss_run` capture whose phase covers the fight and whose six announced Cobras waves follow it,
  so the boss's own numbers are clean and the capture's `xp`, `gold` and `duration_ms` are not. The
  note in `docs/knowledge-base/boss-runs/` says so and quotes no rate for it. Splitting is
  [12](12-boss-run-support.md)'s call.
- ~~**Re-loading changes `capture_stat` and `wave_stat`, which are materialized at ingest.**~~
  Resolved. `reload` and `save` share one `writeDerived`, so both rollups are rebuilt in the same
  transaction as the events by construction; an integration test corrupts a rollup before re-loading
  and asserts it comes back agreeing with `combat_event`.
