# A/B stat weight measurements — 2026-07-31 / 2026-08-01

The measured results of roadmap [32](../docs/roadmap/32-controlled-respec-ab-runs.md)'s controlled
respec runs. **This file is the record; the task folder it came from will be retired.**

Unlike the rest of this folder, this is not one file per capture — it spans 34 captures across six
experiments, and the whole value is in comparing them. Appended to, never rewritten.

## What is settled

| # | Node | Stat | Contrast | Measured effect | 95% interval | Verdict |
|---|---|---|---|---|---|---|
| 1 | `p_zealot` 8→1 | `atkPct` | 14 pp | **+21.9%** physical dps | [1.135, 1.303] | **measured** |
| 2 | `p_aim` 10→1 | `critChance` | 4.5 pp | **+3.89 pp** crit rate | [2.26, 5.52] pp | **measured** |
| 3 | `k_tactics` 10→3 | `special_tactics` (knight) | 7 ranks | **+5.0%** party dps | [1.015, 1.085] | **measured** |
| 4 | `p_rapid` 10→1 | `attackSpeedPct` | 13.5 pp | **+12.8%** attack rate, **+0%** damage | — | **measured, and null for damage** |
| 5 | `p_tactics` 10→0 | `special_tactics` (paladin) | 10 ranks | −0.9% party dps | [0.955, 1.028] | **null, tightly bounded** |
| 6 | `p_crusader` 7→1 | `dmg_holy` | 9 pp | −1.3% holy dps | [0.866, 1.108] | underpowered, no conclusion |

**The headline finding is #3 against #5.** The same node on two characters gives opposite answers:
Battle Tactics is worth +5% party damage on the knight and nothing at all on the paladin. Any
weighting model that scores a talent independently of who holds it cannot express this, and
`objective-weighting.vo.ts:FLAT_WEIGHTS` currently cannot.

---

## 1. `atkPct` — measured, +21.9% physical per 14 points

Captures 13, 14, 15, 17 (rank 8) vs 18–21 (rank 1). Hunt Draken, snapshots 19 vs 21.

| Element | rank 8 | rank 1 | ratio |
|---|---|---|---|
| physical | 918.7 dps | 753.4 dps | **1.219** [1.135, 1.303] |
| holy (control) | 236.2 | 235.7 | 1.002 |

14 points of `atkPct` bought 21.9% more physical damage — **superlinear**, and not what a naive
additive multiplier predicts. `atkPct` moves attack damage only: holy sat still at +0.2%, so it does
not touch spell damage.

This is the anchor. Task 03 measures every other weight relative to it.

## 2. `critChance` — measured, ~1:1 into crit rate

Captures 38–41 (rank 10) vs 42–44 (rank 1). Hunt Mitmah Seer, snapshots 26 vs 27. Capture 40's
segment is 17s (levelup) — harmless here because crit rate is per-hit, not per-second. Capture 45 is
excluded (see *Disqualifying runs*).

| | rank 10 | rank 1 |
|---|---|---|
| physical crit rate | **7.00%** | **3.11%** |
| difference | **+3.89 pp**, 95% [2.26, 5.52] | expected +4.5 |

4.5 points of `critChance` bought 3.89 points of crit rate. The stat does approximately what its
label says.

**This only resolved because crit rate is a binomial proportion.** The same runs measured as damage
give +5.0% physical with an interval spanning 1.0 — no conclusion. See *Measure the direct
observable*.

## 3. `special_tactics` on the knight — measured, +5.0% party damage

Captures 57–60 (`k_tactics` 10) vs 42–44 (`k_tactics` 3). Hunt Mitmah Seer, snapshots 31 vs 20,
paladin and druid builds byte-identical across both sides.

| | control k3 | knight k10 | change |
|---|---|---|---|
| **party dps** | 2817 | 2958 | **+5.0%** [1.015, 1.085] |
| knight dps | 510 | 545 | +6.8% [1.009, 1.126] |
| druid dps | 1372 | 1450 | +5.7% |
| paladin dps | 935 | 964 | +3.0% |
| knight tanking share | 92.7% | 92.7% | 0.0 |
| party damage taken /s | 1.39 | 1.52 | +9.4% |

**The gain is party-wide, not the knight's own damage.** All three characters rose, the knight most.
Tanking *share* did not move, so the mechanism is not "the knight holds a larger fraction" — the
whole engagement is tighter. Damage taken rose with it, consistent with clearing faster and pulling
the next pack sooner.

Robustness: capture 53 ran 27 minutes before this set with the knight still at rank 3 and gives
party 2755 / knight 502 — in line with the 11-hour-older control (2817 / 510) and well below the
rank-10 runs. So the result is not an artefact of comparing two different sessions.

Caveat: 3 control runs against 4 treatment runs, and the interval leans on a between-run spread
estimated from those 3. Two more control runs would put it beyond argument.

## 4. `attackSpeedPct` — the stat works, the damage does not follow

Captures 30–33 (rank 10) vs 34–36 (rank 1). Hunt Mitmah Seer, snapshots 24 vs 25. Capture 37
excluded (see *Disqualifying runs*).

| | rank 10 | rank 1 | change |
|---|---|---|---|
| measured attack interval | **1724.1 ms** | **1951.2 ms** | −11.6% |
| attacks per second | 0.433 | 0.384 | **+12.8%** |
| physical hits per second | 1.547 | 1.512 | +2.3% |
| physical dps | 683.6 | 685.1 | **−0.2%** |

`attack_tick.interval_ms` reports the interval directly with **zero variance**, so the mechanical
effect needed no A/B run at all: 13.5 points of `attackSpeedPct` makes attacks 13.2% more frequent,
exactly as labelled.

**But the extra attacks produce no extra damage.** This is not an underpowered result — the
mechanical half is exact. Physical hit *events* run at ~1.5/s against ~0.43 attacks/s, roughly 3.5
hit events per attack, so most physical damage is not driven by the auto-attack cadence.
**Unexplained, and it must be explained before `attackSpeedPct` is given any weight** — on this
evidence its realised weight is near zero despite the stat working perfectly.

## 5. `special_tactics` on the paladin — null, tightly bounded

Captures 46, 49, 52, 53 (rank 10) vs 42–44 (rank 0). Hunt Mitmah Seer, snapshots 28 vs 27.
Captures 47, 48, 50, 51 excluded as truncated stubs (95s, 13s, 39s, 39s).

Party dps 2793 vs 2817 = **−0.9%, 95% [0.955, 1.028]**. Per-character changes are small with mixed
signs; knight tanking share does not move. Dropping capture 46 (80.4% tanking, a partial failure)
gives −0.5% — same answer.

Ten ranks of Battle Tactics on the paladin changes party throughput by **less than about ±3%**. This
is a genuine negative result, not a failure to measure.

## 6. `dmg_holy` — no conclusion

Captures 22–25 (rank 7) vs 26–29 (rank 1). Hunt Draken, snapshots 22 vs 23.

Holy dps 241.4 vs 244.7 = −1.3%, 95% [0.866, 1.108]. The physical control moved −7.1% in a test that
cannot touch physical, so the noise exceeded the signal.

**Not a null result.** The build already carries `dmg_holy` from Blessed Ammunition (7), Sanctify
(4.8) and Caldera (4); Crusader 7→1 moves the total from ~26% to ~17%, predicting about **+7.7%**
holy damage — comfortably inside the ±12% interval. The experiment could not distinguish +7.7% from
zero. Draken is not the cause: Draken Spellweaver is −5% holy and Warmaster +5%, essentially
neutral.

Needs re-running with more runs, or at rank 10 vs 0.

---

## Method

**Segment.** Every rate divides by the capture's *homogeneous segment* —
`min(ended_at, heterogeneous_at) − started_at` — never the declared duration. A capture that levels
up mid-run stops being one experiment at that instant.

**Pooling.** Runs on a side are pooled by summing damage and summing segment seconds, not by
averaging per-run rates. Intervals use the **between-run** spread, not counting noise (see below).

**Comparability.** Each pair was verified to differ in exactly one talent node across all three
characters, on the same hunt, same roster, same `game_snapshot_id`, with two distinct start
snapshots.

### Disqualifying runs

**Truncated segments are systematically low, not merely noisy.** Bucketed across 7 full runs, the
first 30 seconds average **1747** party dps and everything after is flat at ~2900 — a warm-up while
the party engages. The four truncated Tactics stubs average 1652 dps against 2793 for full runs, a
41% deficit. Any segment under ~60s is unusable, and this is a stronger statement than "wide
interval".

Do **not** respond by trimming the warm-up from every run: tested on the Tactics set, dropping the
first 30s *raised* the coefficient of variation from 2.4% to 4.5% and flipped the result from −0.9%
to +3.4%. Both readings are null, but the sign changing on an analysis choice is the warning — at
3–4 runs a side, **the analysis window must be fixed before looking at the data**.

**Knight loses aggro.** In captures 37 and 45 the knight's share of party damage taken collapsed
from ~91% to 25% and 5%, the hits landed on the backline, and the paladin's hit rate dropped as it
kited. Both runs sat on the low-rank side of their pair, flattering the buff in both experiments.
Excluding capture 37 dropped Rapid Fire's apparent effect from +7.5% to +2.3%.

Captures 32 and 46 sit at 80.4–80.5% — a middle band, so a threshold of 70% does **not** catch them.
Use ~88%, or the backline's damage taken.

### Measure the direct observable

Where a node has an observable more direct than damage, that is what should be measured. Damage
sums are heavy-tailed; counts and proportions are not.

| Node | Direct observable | Resolved? |
|---|---|---|
| `critChance` | crit rate (binomial proportion) | yes — damage did not |
| `attackSpeedPct` | `attack_tick.interval_ms` | yes, with zero variance and no runs needed |
| `special_tactics` | party dps | yes on the knight |

### Noise floors, measured

| Measure | per-run CV | detectable with 4 runs a side |
|---|---|---|
| party damage/sec | **3.2%** | ~4.4% |
| knight tanking share | 1.5 pp | ~2.1 pp |
| paladin physical dps | 6.0% | ~12% |

Pooling all three characters cancels individual variance, so **party dps resolves an effect roughly
three times smaller** than a paladin-only measure. Prefer it.

The counting-noise model (`1/√n` on event counts) runs about **half** the real between-run width and
must not be used on its own once multiple runs per side exist.

### Level does not affect damage

Verified empirically, and it removes the need for time-balanced designs. The knight's build was
frozen at `k_tactics` 3 while it went from level 186 to 195 across 19 hours on one hunt:

- early runs (level ~186): mean **485** knight dps
- late runs (level ~195): mean **483**

No trend. Capture 53, nine hours after its neighbours and at the highest level, sits at 502 — on the
mean. So a control recorded hours earlier stays valid, and blocked designs (4 of one side, then 4 of
the other) are acceptable rather than requiring alternation.

Note that `character_snapshot.level` goes **stale** by design: dedupe refreshes a row without
changing its recorded level, so the level on a snapshot is the level when that build first appeared.

---

## Data index

| Experiment | A-side captures | B-side captures | Snapshots | Hunt |
|---|---|---|---|---|
| `p_zealot` 8 vs 1 | 13, 14, 15, 17 | 18, 19, 20, 21 | 19 / 21 | Draken |
| `p_crusader` 7 vs 1 | 22, 23, 24, 25 | 26, 27, 28, 29 | 22 / 23 | Draken |
| `p_rapid` 10 vs 1 | 30, 31, 32, 33 | 34, 35, 36 (~~37~~) | 24 / 25 | Mitmah Seer |
| `p_aim` 10 vs 1 | 38, 39, 40, 41 | 42, 43, 44 (~~45~~) | 26 / 27 | Mitmah Seer |
| `p_tactics` 10 vs 0 | 46, 49, 52, 53 (~~47, 48, 50, 51~~) | 42, 43, 44 | 28 / 27 | Mitmah Seer |
| `k_tactics` 10 vs 3 | 57, 58, 59, 60 | 42, 43, 44 | 31 / 20 | Mitmah Seer |

Captures 1–12 predate the recording protocol and are not usable: captures 5–10 all link a single
start snapshot because the respec was never witnessed. Captures 11 and 12 are a valid pair
(`p_tactics` 3 vs 0, hunt Dark Torturer) but too short to resolve anything.

## Recording protocol

**A respec is invisible to `characters.list` until the game tab is hard-reloaded.** The game holds
the tree in the live session and only writes it back on reconnect; this is not an HTTP cache
(`cf-cache-status: DYNAMIC`, no `cache-control`). Skipping the reload makes the start-of-run snapshot
dedupe against the old build, and the run records the wrong independent variable.

Respec → **hard-reload the tab** → `make character-snapshot` → confirm a new `character_snapshot`
row was *created* (a refreshed `captured_at` on an existing row means it did not register) → record.

## Open questions

1. **Why does `attackSpeedPct` not convert into damage?** 12.8% more attacks, 0% more damage. Until
   this is understood the stat cannot be weighted.
2. **`special_tactics` is character-dependent** — +5% on the knight, nothing on the paladin.
   `FLAT_WEIGHTS` has no way to express a weight that varies by holder.
3. **`dmg_holy` is unmeasured.** Needs re-running with more power.
4. **Does Battle Tactics reduce the *variance* rather than the mean?** Two of 17 runs blew up on
   knight aggro. Detecting a change in a ~12% failure rate needs on the order of a hundred runs per
   side, so no realistic 5-minute-run design can see it. The +5% mean effect is real and separate
   from this.
