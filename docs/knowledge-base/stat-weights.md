# A/B stat weight measurements — 2026-07-31 / 2026-08-01

The measured results of roadmap [32](../roadmap/32-controlled-respec-ab-runs.md)'s controlled
respec runs. **This file is the record; the task folder it came from will be retired.**

Unlike the rest of this folder, this is not one file per capture — it spans 34 captures across six
experiments, and the whole value is in comparing them. Appended to, never rewritten.

## What is settled

| # | Node | Stat | Contrast | Measured effect | 95% interval | Verdict |
|---|---|---|---|---|---|---|
| 1 | `p_zealot` 8→1 | `atkPct` | 14 pp | **+21.9%** physical dps | [1.135, 1.303] | **measured** |
| 2 | `p_aim` 10→1 | `critChance` | 4.5 pp | **+3.89 pp** crit rate | [2.26, 5.52] pp | **measured** |
| 3 | `k_tactics` 10→3 | `special_tactics` (knight) | 7 ranks | **+3.9%** party dps | [1.004, 1.075] | **measured, marginal** (revised down from +5.0%) |
| 4 | `p_rapid` 10→1 | `attackSpeedPct` | 13.5 pp | **+12.8%** attack rate, **+0%** damage | — | **measured, null for damage, still unexplained** (§4a) |
| 5 | `p_tactics` 10→0 | `special_tactics` (paladin) | 10 ranks | −0.9% party dps | [0.955, 1.028] | **null, tightly bounded** |
| 6 | `p_crusader` 7→1 | `dmg_holy` | 9 pp | −1.3% holy dps | [0.866, 1.108] | underpowered, no conclusion |
| 6b | `p_crusader` 10→0 | `dmg_holy` | 15 pp | **+9.6% to +17%** holy damage/hit | — | **multiplier confirmed, coefficient open** — B side is one truncated run |

**The headline finding is #3 against #5.** The same node on two characters gives different answers:
Battle Tactics is worth a few percent of party damage on the knight and nothing at all on the
paladin — the two intervals barely overlap, and only at the bottom of the knight's. Any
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

## 3. `special_tactics` on the knight — measured, +3.9% party damage

Captures 57–60 (`k_tactics` 10) vs 42–44 **and 61–62** (`k_tactics` 3). Hunt Mitmah Seer, paladin and
druid builds byte-identical across both sides. Capture 63 is excluded (levelled up at 106s).

**Revised down from +5.0% on 2026-08-02.** The original control was captures 42–44 only, recorded
eleven hours earlier. Two fresh controls (61, 62, snapshot 33) recorded 35 minutes *after* the
treatment runs came in at 2847 and 2932 — above the old control's 2817. Pooling all five control runs
is the honest reading, and it moves the answer.

| | control k3 (n=5) | knight k10 (n=4) | change |
|---|---|---|---|
| **party dps** | 2846 | 2958 | **+3.9%** [1.004, 1.075] |
| knight dps | 516 | 545 | +5.6% |
| druid dps | 1402 | 1450 | +3.4% |
| paladin dps | 928 | 964 | +3.9% |
| knight tanking share | 92.7% | 92.7% | 0.0 |
| party damage taken /s | 1.39 | 1.52 | +9.4% |

The effect survives — `t = 2.56`, and the interval clears 1.0 — but only just, and **against the two
fresh controls alone it does not** (2958 vs 2889, +2.4%, `t = 1.30`). Read +3.9% as the point
estimate with a real floor near zero, not as a settled number.

**The gain is party-wide, not the knight's own damage.** All three characters rose, the knight most.
Tanking *share* did not move, so the mechanism is not "the knight holds a larger fraction" — the
whole engagement is tighter. Damage taken rose with it, consistent with clearing faster and pulling
the next pack sooner.

Robustness: capture 53 ran 27 minutes before this set with the knight still at rank 3 and gives
party 2755 / knight 502 — in line with the 11-hour-older control (2817 / 510) and well below the
rank-10 runs. So the result is not an artefact of comparing two different sessions.

Caveat: the two fresh controls did most of the damage to the original estimate, and two runs is a
thin basis for the correction too. Two more `k_tactics` 3 runs would settle whether the answer is
~+4% or ~+2%.

**Lesson, against §"Level does not affect damage".** Level does not shift damage, but *something*
drifted 1.0% between the 11-hour-separated control sets. Time-adjacent controls still matter for
effects this small; the blocked design is only safe when the effect is well clear of ~2%.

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

### 4a. Reconciled against the combat log — partly answered 2026-08-05, corrected 2026-08-06

Roadmap [38](../roadmap/38-capture-data-collection-gaps.md) gap A. Four explanations fitted the
numbers: the extra attacks **miss**, they are **capped**, they land **outside the recorded window**,
or they are **recorded as something other than a `dealt` event**. `make attack-reconcile
captures="30 31 32 33 34 35 36"` re-runs the check.

**Read the correction below before using anything here.** The first version of this section claimed
the gap was closed. It was not.

**What is established.**

- **The stat is genuinely applied — this is not a display bug.** Two independent measures of the
  swing cadence agree: the `fx.atk` frame reports a median gap of **1805 ms** (fast) against
  **2007 ms** (slow), and the median gap between *damage bursts* — physical hits grouped at 400 ms,
  derived from the combat log alone and touching no status frame — reports **1796 ms** against
  **1999 ms**. Swings really are about 11% more frequent.
- **It is not a reporting gap.** The paladin's event mix is `dealt`, `taken`, `healSelf` and
  `potion` on both arms and nothing else; no kind appears on the fast arm that is absent from the
  slow one.
- **Not a window artefact.** Both arms run 298 s segments, 17–20 waves, 15.1–17.8 s mean wave
  duration.
- **Damage per hit does not move**: 448 against 453. The shortfall is in the number of hits, not in
  what a hit is worth. Physical hits per second rose **+2.3%** against **+11%** more swings — so
  hits do not scale with swings, and *that* is the thing to explain.

**Withdrawn 2026-08-06: "damage per attack falls by what the attack rate rises".** It was reported
as a conservation law (−12.2% against +12.8%, product 0.990). It is an arithmetic identity: damage
per attack *is* total damage divided by attack count, so holding total damage fixed and raising the
count shrinks it by construction. It states the premise, not a mechanism. The "extra attacks miss"
arm was withdrawn with it — an attack's interval is ~1.8 s wide and catches spell damage, so an
"empty" interval cannot isolate a whiffed swing.

**Leading candidate, not yet a finding.** `wiki/01-tiers-raridade.md:160` states that Crit, Attack
Speed, Frenzy, Onslaught and Execute scale **the basic hit only**, and are dead "when the basic hit
is a rounding error next to your spells". The paladin fires ~118 attack spells per five-minute run
— `exori dir san` (60–65), `exori dir moe` (34–42), `exori gran con` (14–18), on fixed 4 s and 8 s
cooldowns and **identical on both arms**. A faster basic attack cannot touch the spell half of the
output.

It does not yet add up. Solving two equations across the arms for hits-per-swing and hits-per-cast
puts basic attacks near half of physical hits, which predicts roughly **+5%** damage against the
**−0.2%** measured. Separating the two sources needs the hits attributed to the ability that dealt
them, which the capture stream does not record; the nearest usable proxy is a fight with no spell
rotation running, or the rotation analysis of [roadmap 07](../roadmap/07-rotation-analysis.md).

**The weight stays 0.00% of damage per stat point, with no interval and `isExplained` false.** It is
what 13.5 points bought in this party on this hunt, and it is safe to score with. It is not safe to
generalise, and the mechanism is [roadmap 49](../roadmap/49-attack-speed-on-a-standalone-boss.md)'s.

One consequence is unaffected either way. A greedy DPS walk over the Paladin tree stalls at Rapid
Fire, because a zero-weighted gateway is worth nothing whatever the reason for the zero. That is
[roadmap 33](../roadmap/33-talent-planner-revamp.md)'s problem — an allocator needing lookahead or a
path cost.

## 5. `special_tactics` on the paladin — null, tightly bounded

Captures 46, 49, 52, 53 (rank 10) vs 42–44 (rank 0). Hunt Mitmah Seer, snapshots 28 vs 27.
Captures 47, 48, 50, 51 excluded as truncated stubs (95s, 13s, 39s, 39s).

Party dps 2793 vs 2817 = **−0.9%, 95% [0.955, 1.028]**. Per-character changes are small with mixed
signs; knight tanking share does not move. Dropping capture 46 (80.4% tanking, a partial failure)
gives −0.5% — same answer.

Ten ranks of Battle Tactics on the paladin changes party throughput by **less than about ±3%**. This
is a genuine negative result, not a failure to measure.

## 6. `dmg_holy` — the stat is real; the coefficient is not yet nailed down

### 6a. First attempt — no conclusion

Captures 22–25 (rank 7) vs 26–29 (rank 1). Hunt Draken, snapshots 22 vs 23.

Holy dps 241.4 vs 244.7 = −1.3%, 95% [0.866, 1.108]. The physical control moved −7.1% in a test that
cannot touch physical, so the noise exceeded the signal.

**Not a null result.** The build already carried `dmg_holy` from Blessed Ammunition (7), Sanctify
(4.8) and Caldera (4); Crusader 7→1 moves the total from ~26% to ~17%, predicting about **+7.7%**
holy damage — comfortably inside the ±12% interval. Draken is not the cause: Draken Spellweaver is
−5% holy and Warmaster +5%, essentially neutral.

### 6b. Re-run at 10 vs 0, on a stripped build (2026-08-02) — in progress

Rank 10 costs 165 points on its own (cost is triangular, `cost × r × (r+1) / 2`), so reaching it
needed Blessed Ammunition cut 7→1 and Sanctify 4→1. That is a feature, not a compromise: it drops
the baseline and widens the contrast to `dmg_holy` **6.2% vs 21.2%**, predicting **+14.1%**.

Both sides validated as one experiment by `GET /captures/pair` — `isComparable: true`, independent
variable `p_crusader` 0 → 10, no other node moving.

| | A — Crusader 10 (64, 65, 66) | B — Crusader 0 (67) | old build, `dmg_holy` 17.3 (57–62) |
|---|---|---|---|
| runs | 3 full | **1, truncated to 195s** | 6 full |
| holy damage **per hit** | **390.3** | **356.2** | 374.0 |
| holy dps | 245.2 | 228.0 | 250.5 |
| physical per hit (control) | 461.8 | 493.0 | 457.6 |

**Measure holy damage per hit, not holy dps.** Per-hit CV across the six old-build runs is **1.2%**
against 7.7% for holy dps — it divides out attack rate, uptime and kiting, which is where nearly all
the run-to-run variance lives. It is the tightest measure found in this whole exercise.

The three build points line up on a multiplicative model. Implied base damage per holy hit
(`per-hit ÷ (1 + dmg_holy)`): **321.7** at 21.2%, **318.8** at 17.3%, 335.4 at 6.2%. The first two
agree to 0.9%; only the single B run sits 5% off.

Raw A/B is **+9.6%**. But the physical control — which no part of this respec touches — moved
**+6.8%** on the B side, so that run is not clean. Adjusting holy by the physical control gives
**+17.0%**. The truth is somewhere across that spread and brackets the predicted +14.1%.

**Verdict: `dmg_holy` behaves as a straight multiplier on holy damage, coefficient bounded to
roughly +10% to +17% per 15 pp.** Three more full-length Crusader 0 runs close it; at a 1.2% per-hit
CV that is more than enough for a ±2% answer.

---

## The calibration these produce

Recorded 2026-08-02, from the stat **totals** on each side (`snapshot_stat`), not from talent ranks —
a weight per *stat point* needs the point counts, and talent ranks are not them.

| Stat | totals A → B | effect | **% damage per stat point** |
|---|---|---|---|
| `atkPct` | 22 → 8 | +21.9% physical dps | **1.56** |
| `critChance` | 5.7 → 1.2 | +5.7% physical (derived) | **1.27** |
| `dmg_holy` | 21.2 → 6.2 | +9.6% – 17% holy per hit | **0.64 – 1.13** |
| `attackSpeedPct` | 15 → 1.5 | 0% damage (unexplained, §4a) | **0.00** |
| `special_tactics` (knight) | 10 → 3 ranks | +3.9% party dps | **0.56 / rank** |
| `special_tactics` (paladin) | 10 → 0 ranks | −0.9%, null | **0.00 / rank** |

**`atkPct` is not a plain multiplier; `dmg_holy` is.** Fit `damage ∝ (1 + k · stat)`:

- `dmg_holy` → **k ≈ 1.0**. A pure multiplier, and three build points confirm it (§6b).
- `atkPct` → **k ≈ 1.79**. A plain multiplier over 22 → 8 predicts +13.0%; measured +21.9%.

So **one point of `atkPct` is worth about 1.8 points of `dmg_holy`**, against a zero-resist target
where `objective-weighting.vo.ts` currently scores them equal. The uncertainty is almost entirely
`dmg_holy`'s: the ratio spans roughly 1.3× to 2.7× until §6b's B side is finished.

### Crit damage multiplier — measured, and not constant

`critChance`'s weight is derived, not measured as damage: +3.89 pp of crit rate × the crit
multiplier. Over every `dealt` event carrying `crit`, against the same character-and-element
non-crit mean:

Recomputed over every loaded capture by `make crit-multiplier`, which is where these now come from:

| | multiplier | crit hits |
|---|---|---|
| paladin physical | **2.39×** | 1,403 |
| paladin holy | **2.25×** | 1,181 |
| druid earth | 1.66× | 38 |
| druid death | 1.55× | 59 |
| druid ice | **1.52×** | 222 |
| knight physical | 1.03× | 22 |

### Where it comes from — resolved 2026-08-05

[Roadmap 38](../roadmap/38-capture-data-collection-gaps.md) gap B. **The premise was wrong on two
counts, and what is left is not a stat problem.**

**1. The base multiplier is 1.50×, not 1.0.** `wiki/01-tiers-raridade.md` — "Crit adds +50% base;
this stacks on top". Every row above is 1.50 plus whatever crit damage the build carries, so the
question was never why the numbers are large but why they differ.

**2. The snapshots do carry crit damage.** The claim that neither character has a `critDmg` stat is
false: the paladin carries `critDmg` 4.5 from talents *and* `critDamage` 1.5 from a rolled
attribute, the druid `critDmg` 2.0, the knight nothing. That is the measured order exactly. And the
druid's arithmetic is exact — 1.50 + 0.02 = **1.52** predicted against **1.518** measured on 222 ice
crits.

Two flattening defects fall out of looking:

- ~~**The same concept lands under two keys.** The rarity attribute is named `Crit Damage`, and
  `statKeyFromAttributeName` turns that into **`critDamage`** while talents and item base stats
  spell it **`critDmg`**. Nothing sums them and `objective-weighting.vo.ts` knows only the second,
  so a rolled crit-damage attribute is currently priced at zero. It is a family, not a one-off:
  `Spell Damage` → `spellDamage` against `spellDmgPct`, `Attack Speed` → `attackSpeed` against
  `attackSpeedPct`, `Defense` → `defense` against `def`, plus `maxMana`, `mpRegen` and every
  `Protect *` attribute, all of which weigh 0 today.~~ **Fixed by roadmap 48** — rolled attributes
  are keyed on `game_id` through an explicit map, and all thirteen spellings now land on the key
  everything else uses.
- ~~**The largest source is dropped outright.** `CharacterSnapshot.flatten()` produces no
  imbuement-sourced entries at all (roadmap 02 gap). The paladin's crossbow carries
  `strike:powerful`, which `wiki/03-imbuements.md` puts at **+40% crit damage** — bigger than the
  4.5 + 1.5 the snapshot does record, put together. The druid carries no imbuements on any piece.
  That single term is most of the paladin-versus-druid gap.~~ **Fixed by roadmap 48** — imbuements
  flatten under `StatSource.IMBUEMENT` at the recorded tier's own value, along with Strike's flat
  `critChance` +5. Note this does not close the gap by itself: `StatVector` sums sources additively,
  and whether crit damage really stacks that way is still unproven (roadmap 40).

**What still does not fit, and why the measure is the problem.** Recorded sources plus the 1.50 base
predict 1.90–1.96× for the paladin against 2.25–2.39× measured. More damning, **the ratio is not
constant within one character, one element and one weapon** — split by foe it spans:

| paladin physical | | paladin holy | |
|---|---|---|---|
| Lost Soul | 2.75× | Dark Torturer | 2.30× |
| Mitmah Scout | 2.65× | Grimeleech | 1.96× |
| Dark Torturer | 2.33× | Mitmah Seer | 1.85× |
| Grimeleech | 1.92× | Iks Yapunac Boss | 1.66× |
| Dread Intruder | 1.88× | | |

No stat can produce that. Resistance cannot either — it scales crit and non-crit alike and cancels
in the ratio. What does produce it: the paladin's non-crit physical damage on a *single* foe is
clearly multimodal, a cluster at 300–500 and a second at 600–900, so "the non-crit mean" is a mean
over at least two abilities and the ratio moves with whatever mixture the hunt produces.

**So the crit multiplier as measured here is a ratio of two mixtures, not a property of the build**,
and 2.46× is a Mitmah-Seer number rather than a constant. Settling it needs the hits attributed to
the ability that dealt them, which the capture stream does not record; the sound alternative is to
measure crit damage the way §6b measured `dmg_holy` — one element, one foe, damage per hit.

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

#### On a standalone boss — fixed 2026-08-07, before any boss run was recorded

Both thresholds carry over unchanged, and both are **pre-registered**: `make boss-qualify
captures="68 69"` prints the verdict per capture and every reason for it, and it is run before any
damage number is read. That ordering is the whole point — a rule applied after seeing the arms is a
preference. The numbers live in `boss-run-qualification.vo.ts`, so moving one is a diff and not a
judgement made per run.

| Rule | Threshold | Note |
|---|---|---|
| Homogeneous segment | **≥ 60 s** | Same floor as a hunt. A failed pull ends far sooner and is a warm-up with no steady state behind it |
| Knight's share of the **hits** taken | **≥ 88%** | The hunt number. Whether it means the same against one boss with one aggro table is **untested** |
| Party was never hit | disqualified | There is no share to judge the pull by, and passing it silently is worse than refusing it |
| Nothing bounds the window | disqualified | No `ended_at` and no heterogeneity instant is not a segment |

**The tanking share is a share of hits, and the wording above ("damage taken") was always loose.** A
`taken` event carries a null `amount`; its magnitude is in `hp` (roadmap 35). The published figures
reproduce exactly from **hit counts** — 91.3% on capture 30, 80.4 and 80.5 on 32 and 46, 25.6 on 37
— so 88% is a hit-count threshold, and `boss:qualify` applies it as one.

**On a boss the two bases come apart, and the choice decides the verdict.** Measured whole-capture:

| capture | by hits | by damage (`hp`) |
|---|---|---|
| 30 (hunt) | 91.3% | 92.9% |
| 37 (hunt, aggro lost) | 25.6% | 35.2% |
| 68 | **86.4%** | **97.7%** |
| 69 | **78.9%** | **89.5%** |
| 70 | 100% | 100% |
| 71 | 84.7% | 82.8% |

The knight takes the boss's big hits while the backline takes small chip damage, so a single-target
fight separates the two measures in a way a hunt does not — 11 points on capture 68. Against the 88%
floor, captures 68 and 69 fail on hits and pass on damage. **Which basis a boss run should be judged
on is unresolved**, and it has to be settled before the runs, not after.

Two things it deliberately does **not** do. `emptyTickShare` is reported and never disqualifies — it
is the observable roadmap 49 is testing, and a rule that threw out the runs where the extra attacks
missed would delete the finding. And a disqualified run stays in the report by name: excluding
capture 37 moved Rapid Fire's apparent effect from +7.5% to +2.3%, which was only auditable because
the exclusion was written down.

### Measure the direct observable

Where a node has an observable more direct than damage, that is what should be measured. Damage
sums are heavy-tailed; counts and proportions are not.

| Node | Direct observable | Resolved? |
|---|---|---|
| `critChance` | crit rate (binomial proportion) | yes — damage did not |
| `attackSpeedPct` | `attack_tick.interval_ms` | yes, with zero variance and no runs needed |
| `special_tactics` | party dps | yes on the knight |
| `dmg_holy` | damage **per hit** of that element | yes — 1.2% CV against 7.7% for dps |

### Noise floors, measured

| Measure | per-run CV | detectable with 4 runs a side |
|---|---|---|
| paladin holy damage **per hit** | **1.2%** | ~1.7% |
| party damage/sec | **2.4%** | ~3.3% |
| knight tanking share | 1.5 pp | ~2.1 pp |
| paladin physical dps | 6.0% | ~12% |
| paladin holy dps | 7.7% | ~15% |

Damage **per hit** is the tightest measure found here, by a factor of six over the same element's
dps. It divides out attack rate, uptime and kiting, which is where nearly all the variance lives.
Use it for any node that scales a damage element.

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
| `k_tactics` 10 vs 3 | 57, 58, 59, 60 | 42, 43, 44, 61, 62 (~~63~~) | knight 31 / 20, 35 | Mitmah Seer |
| `p_crusader` 10 vs 0 | 64, 65, 66 | 67 (truncated) | 36 / 37 | Mitmah Seer |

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

1. **Why does `attackSpeedPct` not convert into damage?** Still open — §4a narrowed it and an
   earlier revision wrongly declared it closed. Established: the swings are real and ~11% more
   frequent (confirmed against damage timing, not just the status frame), nothing is missing from
   the recording, and damage per hit does not move — so hits are not scaling with swings. The
   leading candidate is that attack speed scales only the basic hit while most of the paladin's
   damage is spells on fixed cooldowns, but the arithmetic leaves a ~5% gap. Roadmap 49.
2. **`special_tactics` is character-dependent** — +5% on the knight, nothing on the paladin.
   `FLAT_WEIGHTS` has no way to express a weight that varies by holder.
3. **`dmg_holy`'s coefficient is open**, bounded to roughly +10–17% per 15 pp. Three more full
   Crusader 0 runs close it (§6b).
4. ~~**What else is the flattening mispricing?** Gap B found `Crit Damage` landing under
   `critDamage` while everything else says `critDmg`, and the same collision hits `spellDamage`,
   `attackSpeed`, `defense`, `maxMana`, `mpRegen` and every `Protect *` attribute — all weighted 0
   today. Separate from imbuements being dropped wholesale, which is roadmap 02's gap.~~ **Closed by
   roadmap 48**, which left two keys deliberately unpriced rather than guessed: `onslaught` (a
   fatal-blow proc, and `combat_event.fatal` is false on every loaded capture) and `mpRegenPct`.
   Both now report as unweighted instead of scoring zero in silence. Two spellings outside 48's
   scope are still unreconciled and belong to roadmap 40: `item_attr`'s `bonus.critChance` against
   `critChance`, and imbuement skill keys (`melee`, `distance`) against `skills.melee`.
5. **Does Battle Tactics reduce the *variance* rather than the mean?** Two of 17 runs blew up on
   knight aggro. Detecting a change in a ~12% failure rate needs on the order of a hundred runs per
   side, so no realistic 5-minute-run design can see it. The +5% mean effect is real and separate
   from this.
