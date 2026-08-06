# 49 — Does attack speed pay on a boss? The context-dependent weight

**Depends on:** 50 · **Status:** not-started · **Estimate:** 5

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
- **Boss availability may not allow a clean A/B.** Doc 12 records `autobossstate {until, list,
  running, pos, kills, deaths}` and a token-gated `boss.activeFor`, so boss runs appear to be
  session- and timer-bound. Whether the same boss can be fought four times a side, close enough
  together for the controls to hold, is unknown and decides whether this design is runnable at all.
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
