# 43 — Damage formula: collection and fit

**Depends on:** 19, 34 · **Status:** not-started · **Estimate:** 7

## Context
- `explorations/07-damage-formula.md` proved resistance exactly
  (`dealt = floor(base × (1 − resist/100))`) against 7,179 hits, and proved the client bundle does
  not contain the roll. What stayed blocked is the **base roll**: no capture in the database has
  exact character stats attached, so a level term, a skill term and a flat term cannot be separated.
- The fix is not more code. `docs/damage-formula-data-collection.md` is a finished 247-line protocol
  — five rules, five-minute windows, bracketed snapshots, empty rotation, weapon only — costing
  about three hours of hunting, most of it levelling. It has never been scheduled.
- Doc 32 is the precedent and it worked: a deliberate play-then-measure item that shipped six
  measured stat weights into `stat_calibration`.
- Everything downstream waits on this — doc 44's predicted damage, doc 14's tier list, doc 08's gear
  scoring, and the notable pricing doc 33 still calls uncalibrated.

## Technical Details:
- **Back-end** — run the protocol as written; it needs no new recorder features, which is why this
  item is mostly playtime.
- **Back-end** — fit `base = f(level, skill, weapon atk, modifiers)` per damage source. The four
  sources are already separated in `explorations/07`: auto-attack, single-target spell, area spell
  and weapon element proc, the last identifiable because its range is independent of the spell cast.
- **Back-end** — store the fitted coefficients as reference data beside `stat_calibration`, with a
  sample count and a confidence interval per coefficient. A bare number is not a result (doc 14's
  rule).
- **Back-end** — validate against a capture the fit did not see and record predicted vs actual. The
  fit is published falsifiable or it is not published.
- **Back-end** — the low-level-character route first: `damage-formula-data-collection.md` argues an
  additive constant that vanishes into rounding at level 250 is 30% of the hit at level 8. Cheapest
  window, largest signal.
- **Database** — a coefficients table mirroring `stat_calibration`, so doc 44 and doc 14 read one
  shape.
- **Front-end** — none.

### Technical References:
- `docs/damage-formula-data-collection.md` — the protocol; the five rules and the three-hour budget.
- `docs/explorations/07-damage-formula.md` — the resistance proof, the four-source separation, and
  the exact reason the existing four captures cannot answer this.
- `docs/roadmap/32-controlled-respec-ab-runs.md` — the shape to copy, including its scoping decision
  to drop a weight rather than wait for data that never arrives.
- The two rods are the natural experiment: `springsprout rod` and `underworld rod` share `wandMin`,
  `wandMax` and `element.atk`, differing only in element.
- `packages/api/src/config/database/schemas/stat-calibration.schema.ts` — the storage precedent.
- Overkill inflates damage-to-kill by ~10–13% (doc 14); correct before using kills as a denominator.
- Timed events (`adminConfig.events`) shift outcomes with no build change; `game_snapshot` on each
  capture is what makes a contaminated window detectable.

## Blockers:
- **This is play time, not engineering time.** Three hours of deliberate hunting at prescribed gear
  and levels. No amount of code shortens it, and the item cannot start without it.
- **A window without bracketing snapshots is unusable.** The protocol's first rule exists because
  the socket's `levelup` frame carries only `memberId` and never the new level, so
  `levelup_event.level` is null and a level moving mid-window is unrecoverable — the exact failure
  that killed captures 2–4.
- **`special_execute` stays unmeasurable regardless.** `combat-event.entity.ts:21` records `killed`
  but never the target's remaining HP, so time-in-execute-window cannot be recovered from any
  capture, existing or future.
- **Crit is fitted on a known-disputed input.** Doc 14 records a measured 3.19% crit rate against a
  disagreeing bonuses panel; resolve that before trusting any crit coefficient.
