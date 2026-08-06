# 32 — Controlled respec A/B runs

**Depends on:** 04, 05, 34 · **Status:** done · **Estimate:** 7

> **Done 2026-08-02.** Six stats are measured — `docs/knowledge-base/stat-weights.md` — and
> `stat_calibration` carries them into the planner, replacing the hand-written `FLAT_WEIGHTS`.
> **`special_gift_of_life` is deliberately not delivered here**: it was scoped as a death-frequency
> read off existing captures, and no party death turns out to be recorded anywhere.
> [35](35-party-wipes-and-death-history.md) owns getting that signal collected and weighting the
> node once it exists.

## Context
- Every planner ranks by summing weighted stat points, and that sum treats `+1.5% atkPct` as worth
  exactly `+1.5% dmg_holy`. They are not equal: `atkPct` adds into a base that includes weapon
  attack and level, `dmg_holy` multiplies total output. The conversion factor between them is the
  missing term, and without it a ranking is ordered but not calibrated.
- The consequence is measurable and wrong. Simulating a greedy path-cost allocation over the Paladin
  tree under a DPS filter buys its **first notable at level 371** (Positional Tactics). The
  hand-built ladder in `docs/knowledge-base/builds/rp-183-divine-hybrid-spear-shield.md:95` puts Double Shot at ~level
  300 and Divine Caldera in the core early. The model contradicts a build that works.
- `docs/explorations/07-damage-formula.md` established the base roll cannot be recovered from the
  captures on hand — the `levelup` frame carries no level, so level-at-capture is unknown for all
  but one capture. That is a property of *passive* capture, not of the game.
- A **controlled** run removes the unknown instead of solving for it: same character, same hunt,
  same level, one talent respec between runs. Everything the base roll depends on is held constant,
  so the ratio of recorded damage is the ratio of the two stats' real worth.
- Unblocks 33 and improves 08, 09 and 14 — all four rank stats against each other today with no
  calibration.

## Technical Details:
- **Protocol** — a run pair is: fix character, hunt and level; record baseline; respec exactly one
  node; record again; compare. The level must not change mid-pair, which caps a run at the time it
  takes to gain a level (the paladin gained 8 levels in a 123-minute capture — doc 10).
- **Pairs to run** — `atkPct` vs `dmg_holy` (the calibration term), `critChance` vs `atkPct`,
  `attackSpeedPct` vs `atkPct`. Three pairs pin the whole additive group to one scale.
- **Special effects** — `special_tactics` at 3 ranks vs 0 across the whole party, and
  `special_precision` (Double Shot I) on vs off. These are the terms with no derivation at all, so a
  measured pair is the only route to a number.
- **`special_gift_of_life`** — not a damage pair, and **out of scope**. Its value is death frequency,
  which was expected to be derivable from existing captures; it is not, because no death is recorded
  anywhere. [35](35-party-wipes-and-death-history.md) owns it.
- **Back-end** — a comparison read over two capture ids: same-hunt check, damage-per-second delta
  per element, and the derived weight ratio with its confidence interval. Not a new capture path —
  doc 05's combat analytics already aggregates the hits.
- **Back-end** — the output is a calibration table of stat key → relative weight, consumed by
  `objective-weighting.vo.ts:FLAT_WEIGHTS`, which is a hand-written constant today.
- **Database** — no new table needed if the calibration lands as seeded reference data; a run pair
  is two existing `capture` rows plus the node that changed.
- **Front-end** — none. This item produces numbers and a document, not a screen.

### Technical References:
- `docs/damage-formula-data-collection.md` — the hunting plan already written for this.
- `docs/explorations/07-damage-formula.md` — proves `dealt = floor(base × (1 − resist/100))` exactly
  over 7,179 hits, and proves the base roll is blocked on data rather than method.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `FLAT_WEIGHTS` and
  `UNVERIFIED_STAT_KEYS` are the two constants this item replaces with measurements.
- `packages/api/src/domain/entity/combat-event.entity.ts:21` — records `killed` but never the
  target's remaining HP, which is why `special_execute` cannot be measured from captures and needs
  the closed-form assumption instead.
- `docs/knowledge-base/builds/rp-183-divine-hybrid-spear-shield.md:95` — "No Double Shot… It only pays once II and III
  are also affordable (~lvl 300+)" — the expert judgement the calibrated model has to reproduce.
- Respec projection already exists (`project-respec.use-case.ts`), so the point accounting for a
  pair is a solved problem.

## As built
- **A respec is invisible to `characters.list` until the game tab is hard-reloaded.** The game holds
  the talent tree in the live session and only writes it back on reconnect; this is not an HTTP cache.
  Captures 5–10 were all lost to it — four carry labels asserting a `p_tactics` difference no
  snapshot backs. The order that works: respec → hard-reload → `make character-snapshot` → confirm a
  new `character_snapshot` row was **created** → start recording.
- **`character_snapshot.captured_at` is overwritten on dedupe**, so a snapshot's timestamp drifts
  later than the captures naming it as their start. Comparability keys on `created_at`; `captured_at`
  ordering is not usable for it.
- **The party levels faster than an experiment runs** — three levels in three hours. Requiring equal
  level at both start snapshots rejects sound pairs, so the pairing rule is a tolerance.
- **A weight comes from a set of runs, not a pair.** Every usable experiment is 3–5 captures a side,
  and the pair comparison's `ratioInterval` is counting noise — about **half** the real between-run
  width. The uncertainty on a calibrated weight is the between-run spread, not that interval.
- **The measure is per stat, not universally damage rate.** Damage rate resolved one of the four
  stats; `critChance` needed crit rate, `attackSpeedPct` needed `attack_tick.interval_ms`, and
  `dmg_holy` needed damage **per hit** (1.2% CV against 7.7% for the same element's dps). A
  calibration row records which observable it came from or it cannot be audited.
- **A weight can depend on who holds the stat.** `special_tactics` is +3.9% on the knight and null on
  the paladin, so the table is keyed on `(statKey, objective, vocation)` with `vocation` nullable.
- **`atkPct` is not a plain multiplier and `dmg_holy` is.** Fitting `damage ∝ (1 + k · stat)` gives
  k ≈ 1.0 for `dmg_holy` and **k ≈ 1.79** for `atkPct` — so one point of `atkPct` is worth about 1.8
  points of `dmg_holy`, where the retired `FLAT_WEIGHTS` scored them equal.
- **`attackSpeedPct` measures 0, and that is an anomaly rather than a result.** The stat provably
  works (+12.8% attacks, near-zero variance) and provably buys no damage, so it keeps its row *and*
  stays in `UNVERIFIED_STAT_KEYS` — the two lists are not complements.
- **The calibration severs the Paladin tree's greedy frontier.** With `attackSpeedPct` at 0 a greedy
  DPS walk stalls dead at Rapid Fire, a gateway node the tier above depends on; the old flat table
  only got past it by scoring it 1 without evidence. `stat-calibration-sanity.integration.test.ts`
  asserts the stall **on purpose**, so it fails the day roadmap 38 gap A explains the stat.
  [33](33-talent-planner-revamp.md) owns the other half — an allocator needs lookahead or a path cost.

## Blockers:
- **Respec has a real in-game cost.** `docs/roadmap/10-talent-planner.md` ships a respec projection
  but nothing in the repo records what a reset charges. If it is gold- or store-gated, the number of
  pairs affordable is the real constraint on this item, not the run time.
- **No death is recorded anywhere — resolved by dropping the scope.** The `hp = 0` reading was
  disproven on 2026-08-02 across 62,890 events: it is a mana shield absorbing a hit, not a character
  dropping. `special_gift_of_life` moved to [35](35-party-wipes-and-death-history.md).
- **One level of drift invalidates a pair, and it has already happened twice.** Captures 5 and 6
  both went heterogeneous on `levelup` within six minutes of starting, leaving 2.8 and 5.6 usable
  minutes of ten. With one talent point per level (`talent-tree.vo.ts:78`), a pair must be short or
  run where XP per level is long. Which hunts satisfy that is unmeasured, and doc 34 owns whether
  the recorder should stop itself on a levelup.
- **The first attempt produced an unusable pair.** Captures 5 and 6 (Draken, 2026-07-31) are
  structurally perfect — 34 waves each, 5,541 `dealt` events, all three members present — and
  unusable, because both link `start_snapshot_id = 4` from 13 hours earlier and the respec between
  them is recorded nowhere. Doc 34 is the fix and is why it is a dependency.
- **`special_momentum` stays out of scope.** Doc 10 flags it as a proc that erases a wait rather
  than shortening it — non-linear, so a two-point A/B measures one point on a curve, not a weight.
