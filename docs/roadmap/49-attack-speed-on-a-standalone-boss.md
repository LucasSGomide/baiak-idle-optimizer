# 49 — Does attack speed pay on a boss? The context-dependent weight

**Depends on:** 50 · **Status:** parked · **Estimate:** 5

## Context
- Roadmap 38 gap A measured `attackSpeedPct` at **0% damage per point** and did **not** explain it.
  What it established: the swings are real and ~11% more frequent (the `fx.atk` frame and the median
  gap between damage bursts agree to within 10 ms), nothing is missing from the recording, and
  damage per hit does not move. So hits are not scaling with swings. Its first explanation —
  damage per attack falling by what the rate rises — was withdrawn as an arithmetic identity.
- **The leading candidate is a rotation question, not a boss question.**
  `wiki/01-tiers-raridade.md:160` says attack speed scales the **basic hit only**, dead "when the
  basic hit is a rounding error next to your spells", and the paladin fires ~118 attack spells per
  five-minute run on fixed 4 s and 8 s cooldowns, identical on both arms. That would explain a
  muted effect but not a zero one: a two-equation fit across the arms puts basic attacks near half
  of physical hits, predicting ~+5%.
- **A standalone boss changes two things at once**, which is why it is the useful test. One target
  with a large HP pool, so nothing runs out to hit; and a fight long enough that the spell rotation
  and the basic attack can be told apart by their cadences. If the weight is non-zero there, the
  seeded 0 is not a weight but a weight *in one context*.
- That is the item's real subject. `stat_calibration` is keyed on
  `(stat_key, objective, vocation)`; there is no column for the encounter. The table already grew a
  vocation key for exactly this reason — `special_tactics` is +0.56/rank on the knight and
  −0.09 on the paladin, and a flat `statKey → number` could not hold both. Encounter kind is the
  same problem one axis over, and finding a second stat that needs it is what justifies the column.
- Trying to answer it from boss *waves* inside hunt captures failed: 8 waves on one arm and 4 on the
  other, and the two measures disagree in sign. Not a result. A standalone boss run is minutes of
  single-target data per file — capture 68 alone holds 717 attack ticks against Rupture, more than
  either arm of the whole `p_rapid` experiment.
- Blocked on doc 50: those boss captures load as zero combat events today.

## Technical Details:
- **Recording** — an A/B on `p_rapid` 10 vs 1, exactly as §4 ran it, against the same boss. Follow
  the recording protocol in `stat-weights.md`: respec → **hard-reload the tab** → `make
  character-snapshot` → confirm a new `character_snapshot` row was created → record.
- **Recording** — the paladin is the subject and the knight and druid are the controls; their builds
  must be byte-identical across both arms, as they were for §4. A control that moves is how §3 was
  revised down by a fifth.
- **Analysis** — the observable is **damage per attack**, `make attack-reconcile`'s `amountPerTick`,
  not dps. §4a's whole finding is that dps hid the mechanism and damage per attack showed it, and
  *Measure the direct observable* records the same lesson three more times.
- **Analysis** — report `emptyTickShare` alongside it. On trash it was ~1% on both arms; if it
  climbs on the fast arm against a boss, the extra attacks are being wasted for a different reason
  and the answer is not simply "it pays here".
- **Analysis** — split the paladin's damage into basic-attack and spell halves, which is the
  measurement 38 could not make. A boss fight is single-target, so a hit belongs to the swing
  cadence or to a `cast_event` cooldown and the two periods are distinguishable; on trash they are
  not, and on the slow arm the swing period (1951 ms) sat so close to the effective cast period
  (~2000 ms) that a naive window could not separate them at all.
- **Analysis** — `make crit-multiplier <boss capture ids>` on the same files, for free. A boss fight
  is single-target and single-ability-mix, which is the controlled sample gap B concluded the crit
  multiplier actually needs.
- **Back-end** — if the answer is that the weight differs, `stat_calibration` needs an encounter
  axis: a nullable `context` alongside `vocation`, null meaning "measured on ordinary hunting", and
  `StatCalibrationSet.find` extended to pick on it the way it already picks on vocation. Do not add
  the column before the measurement says it is needed.
- **Back-end** — `objective-weighting.vo.ts` would then need the caller to say which context it is
  scoring for. Today `WeightingOptionsType` carries `vocation` only.
- **Docs** — a new section in `docs/knowledge-base/stat-weights.md`, and §4a's closing caveat
  ("a solo character, or one whose damage is not target-limited, is untested") either struck or
  confirmed.

### Technical References:
- `docs/knowledge-base/stat-weights.md` §4a — the reconciliation, the four ruled-out explanations,
  and the scoping sentence this item exists to settle.
- `docs/knowledge-base/stat-weights.md`, *Measure the direct observable* and *Noise floors* — why
  the observable is damage per attack, and how many runs a side an effect of a given size needs.
- `docs/knowledge-base/stat-weights.md`, *Recording protocol* — the hard-reload step, without which
  the run records the wrong independent variable.
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — the `attackSpeedPct` entry
  and its scoping comment; the `special_tactics` pair below it is the precedent for a keyed axis.
- `packages/api/src/config/database/schemas/stat-calibration.schema.ts` — the
  `(stat_key, objective, vocation)` unique key a context column would extend.
- `packages/api/src/domain/value-object/stat-calibration.vo.ts` — `find`, and its vocation-then-null
  fallback, which a context axis would mirror rather than reinvent.
- `packages/api/src/entry-point/cli/reconcile-attack-ticks.cli.ts` — `make attack-reconcile`, the
  measurement, already written and used for §4a.
- `docs/roadmap/50-load-wave-less-boss-captures.md` — the ingest this depends on, and the table of
  what captures 68–71 hold.
- `docs/roadmap/07-rotation-analysis.md` — the other way at the basic-attack-versus-spell split,
  from the rotation side rather than the stat side.
- `docs/roadmap/33-talent-planner-revamp.md` — the consumer. A non-zero `attackSpeedPct` in a boss
  context does not remove 33's gateway problem for hunting, but it changes what the planner should
  say when the objective is a boss run.

## Blockers:
- **Boss availability is resolved, and it rules out the original design.** Each boss can be fought
  **once per day**; several different bosses can be fought in one session (captures 88, 89, 91 and
  93 are four bosses inside one hour). So "four qualifying runs a side against the same boss" is
  not runnable — it would take eight days.
  The replacement is a **matched-pairs** design: day 1 fights bosses A–D on one arm, day 2 fights
  the same A–D on the other. Each boss is its own pair, so the unexplained boss defence scaling
  cancels within the pair rather than needing a model. Levelling between the days is harmless —
  §*Level does not affect damage*. This changes the analysis: pool the four per-boss **ratios**,
  not summed damage over summed seconds, because §*Method*'s pooling rule was written for repeated
  runs of one hunt. Task 04 still says the latter and must be updated before any measurement.
- **A boss fight may be too short for four runs a side.** Captures 68–71 ran 255–599 seconds, which
  is comparable to a hunt capture, but §*Disqualifying runs* rules out any segment under ~60s and a
  failed boss pull may end far sooner than that. The disqualification rule needs a boss equivalent
  before the runs start, not after — §*Disqualifying runs* is explicit that the analysis window must
  be fixed before looking at the data.
- **Boss HP and defence scaling is unexplained** (doc 12's blocker: measured ~9.45× base against no
  combination of the published multipliers). It does not block measuring a *ratio* between two arms
  on the same boss, but it does block turning that ratio into a predicted damage number.
- **The knight losing aggro invalidated two of seventeen hunt runs** and the detection threshold is
  a tanking share around 88%. Whether tanking share means the same thing against a single boss, and
  what threshold disqualifies a boss run, is undefined.
- **The 88% tanking floor may be wrong for bosses, and it is now the binding constraint.** It has
  rejected **5 of 8** boss runs recorded so far — 68, 69, 71 and then 91 (0.689) and 93 (0.781). It
  was carried over from hunts unchanged and is flagged untested against a single aggro table. Decide
  whether it comes down before the next recording session, as a deliberate diff to
  `boss-run-qualification.vo.ts` — it is pre-registered, so changing it after seeing an arm is not
  available.
- **A first attempt was recorded on 2026-08-08 and is unusable.** Captures 88–94. Three faults, kept
  here so they are not repeated: the fast arm had **no qualifying runs**; every run was a
  **different boss**, so no pair exists; and the nine `p_rapid` points were taken partly from
  `p_relentless`, which is `atkPct` 2.5/rank — the fast arm ran ~4% down on physical damage against
  a predicted ~+5% effect, which would have made a null unreadable. Donor points must come from the
  `hpPct` nodes (`p_grace`, `p_sanctuary_p`, `p_vitality`) only.
  Not a fault: the knight's amulet and ring moved mid-arm. Those items are `absorb.*` mitigation
  plus 3 melee skill, so they cannot reach the paladin's basic-hit damage per attack, and gear
  swaps between runs are forced by survival anyway.
- **Capture 89's `emptyTickShare` was 14.6%**, against ~0 on every other boss run. Unexplained, and
  it is the one signal that would mean "the extra attacks are wasted" rather than "attack speed pays
  here". Watch for it recurring before committing a full arm to that boss.
