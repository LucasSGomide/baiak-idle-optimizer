# 03 — Stat weight calibration

**Roadmap:** [32](../../roadmap/32-controlled-respec-ab-runs.md) · **Scope:** back-end · **Depends on:** 02

> **Rewritten 2026-08-02 against measured data.** The first draft assumed one pair per weight, task
> 02's interval as the uncertainty, damage rate as the universal measure, and a flat
> `statKey → number` table. All four are wrong — see *What the measurements changed* below. The
> numbers this task seeds are in `measurements/2026-08-01-ab-stat-weights.md`, which is the source of
> truth; this task carries them into the planner, it does not re-derive them.

## Context

- `objective-weighting.vo.ts:FLAT_WEIGHTS` is a hand-written constant asserting `atkPct: 1`,
  `critChance: 1` and `spellDmgPct: 1` — that one point of each is worth the same — with nothing
  behind it. Every planner in the repo ranks on that assumption.
- It is demonstrably wrong. A greedy path-cost allocation over the Paladin tree under those weights
  buys its first notable at level 371; `builds/rp-183-divine-hybrid-spear-shield.md:95` puts Double
  Shot at ~300 and Divine Caldera in the core early. The gap is the uncalibrated `atkPct` term.
- Six controlled experiments now measure four of those stats. **This slice carries the measured
  numbers into `weightFor` and nothing more** — the measuring is done.

### What is measured, and what it says

Every figure below is a *marginal* rate, derived from the recorded stat totals on both sides of a
pair, not from the talent ranks:

| Stat | totals A → B | effect | **% damage per stat point** | source |
|---|---|---|---|---|
| `atkPct` | 22 → 8 | +21.9% physical dps | **1.56** | §1 |
| `critChance` | 5.7 → 1.2 | +5.7% physical | **1.27** | §2, derived |
| `dmg_holy` | 21.2 → 6.2 | +9.6% – 17% holy per hit | **0.64 – 1.13** | §6b |
| `attackSpeedPct` | 15 → 1.5 | 0% damage | **0.00** | §4 |
| `special_tactics` (knight) | 10 → 3 ranks | +3.9% party dps | **0.56 / rank** | §3 |
| `special_tactics` (paladin) | 10 → 0 ranks | −0.9%, null | **0.00 / rank** | §5 |

**`atkPct` is not a plain multiplier and `dmg_holy` is.** Fitting `damage ∝ (1 + k · stat)`,
`dmg_holy` gives k ≈ 1.0 — a pure multiplier, confirmed by three build points whose implied base
damage agrees to 0.9%. The same fit on `atkPct` gives **k ≈ 1.79**: 22 → 8 would predict +13.0% as a
plain multiplier and measured +21.9%. So **one point of `atkPct` is worth about 1.8 points of
`dmg_holy`**, where `FLAT_WEIGHTS` currently scores them equal against a zero-resist target. That
ratio is this task's headline output.

`critChance`'s figure is derived, not measured as damage: +3.89 pp of crit rate (binomial, measured)
× the paladin's physical crit multiplier of 2.46× (24,945 normal hits at 451 mean, 1,001 crits at
1,109). It must be recorded as derived — see the criteria.

## What the measurements changed

1. **A weight comes from a set of runs, not a pair.** Every usable experiment is 3–5 captures a side.
   Provenance is a capture list, and the schema must hold one.
2. **Task 02's `ratioInterval` is counting noise and must not be reused here.** It runs about **half**
   the real between-run width. The uncertainty on a calibrated weight is the between-run spread of
   the per-run measures, full stop.
3. **The measure is per stat, not universally damage rate.** Damage rate resolved exactly one of the
   four: `critChance` needed crit rate, `attackSpeedPct` needed `attack_tick.interval_ms`, `dmg_holy`
   needed damage **per hit** (1.2% CV against 7.7% for the same element's dps). A calibration row has
   to say which observable it came from or the number cannot be audited.
4. **A weight can depend on who holds the stat.** `special_tactics` is +3.9% on the knight and null
   on the paladin. The table is keyed on `(statKey, objective, vocation)` with `vocation` nullable,
   and `weightFor` prefers a vocation-specific row over the null one.
5. **`attackSpeedPct` calibrates to 0, and that is an anomaly, not a result.** The stat provably
   works (+12.8% attacks, near-zero variance) and provably yields no damage. Seeding a bare 0 records
   an unexplained contradiction as settled fact; it carries a note and stays in
   `UNVERIFIED_STAT_KEYS`. Roadmap 38 gap A owns explaining it.
6. **A measured weight is local to the build it was measured near.** `atkPct` at 1.56%/pp was
   measured going 22 → 8; nothing says it holds at 60. The row records the stat total it was measured
   at so a planner cannot silently extrapolate off a cliff.

## Technical details

- **Back-end** — a calibration is `(statKey, objective, vocation?) → weight`, in *percent of damage
  per stat point*, carrying: the observable it was measured on, the stat totals on each side, the
  between-run interval, the capture ids, and the date. `atkPct` is the natural reference for
  reporting a ratio, but the stored weights are absolute rather than anchored — an anchor that later
  moves would silently rescale every other row.
- **Back-end** — `weightFor` gains an optional `vocation`. Resolution order: calibrated row for that
  vocation → calibrated row with null vocation → `FLAT_WEIGHTS`. A partial calibration stays usable
  and deleting `FLAT_WEIGHTS` is not in scope.
- **Back-end** — element stats keep their existing resistance scaling. A calibrated `dmg_holy` weight
  multiplies the `1 − resist/100` term rather than replacing it; the resistance half is measured
  (`docs/explorations/07-damage-formula.md`) and must not be re-derived.
- **Back-end** — a calibrated weight must never widen `PlannerObjective`'s meaning: the objective
  still selects *which* stats count, calibration only sets *how much*.
- **Back-end** — a stat key whose calibration is flagged unexplained (`attackSpeedPct`) stays in
  `UNVERIFIED_STAT_KEYS` even though it has a row. The two lists are therefore **not** strict
  complements, unlike the first draft's assertion — presence of a weight is not proof of
  understanding.
- **Seeders** — the calibration lands as seeded reference data, so it is reproducible and diffable
  rather than a migration of computed numbers.
- **Database** — a calibration table keyed on `(stat_key, objective, vocation)` with `vocation`
  nullable, holding weight, interval bounds, observable, measured-at stat totals, source capture ids
  and the date measured. Nullable `vocation` in a unique key needs `NULLS NOT DISTINCT`, as
  `capture_stat` already does.

## Acceptance criteria

- [x] `(integration)` a calibration row upserted twice on the same
      `(stat_key, objective, vocation)` leaves one row, including when `vocation` is null
- [x] `(unit)` `weightFor` prefers a vocation-specific calibration over a null-vocation one for the
      same stat key, and falls back to the null-vocation row when no specific one exists
- [x] `(unit)` `weightFor` falls back to `FLAT_WEIGHTS` for a stat key with no calibration at all
- [x] `(unit)` `special_tactics` resolves to a non-zero weight for `knight` and zero for `paladin`
      from the same seeded data — the character-dependence is expressible, asserted end to end
- [x] `(unit)` a calibrated element stat is still scaled by target resistance; against a 50%-resist
      target a `dmg_holy` weight is half its calibrated value
- [x] `(unit)` a calibrated weight carries its observable, its interval, the stat totals it was
      measured between, and more than one source capture id
- [x] `(unit)` `attackSpeedPct` calibrates to 0 **and** remains in `UNVERIFIED_STAT_KEYS`, so a score
      leaning on it still names it in `unverified`
- [x] `(unit)` a weight whose interval spans zero is reported as such rather than as a point estimate
      — `special_tactics` on the paladin is the case in hand
- [x] `(integration)` the seeder is idempotent — re-running leaves the calibration unchanged
- [x] `(unit)` a calibration citing fewer than two captures, or no contrast between its two stat
      totals, is refused — the shape a single incomparable pair would produce
- [x] `(integration)` sanity check, not an input: a greedy walk over the **real seeded** Paladin tree
      under the hand-written weights reproduces roadmap 32's finding — Positional Tactics first, past
      level 300

## What building it found

**The calibration severs the Paladin tree's greedy frontier.** `attackSpeedPct` measured 0, and
Rapid Fire is a gateway node — the tier above it is unreachable without a rank. The hand-written
table only bought through it by scoring it 1 without evidence; with the measured weight a greedy DPS
walk stops dead with Faith (`manaPct`), Rapid Fire and Vitality (`hpPct`) as the only legal points.

Recorded rather than worked around: `stat-calibration-sanity.integration.test.ts` asserts the stall
on purpose, so the day [roadmap 38](../../roadmap/38-capture-data-collection-gaps.md) gap A explains
`attackSpeedPct` the test fails and says so. [Roadmap
33](../../roadmap/33-talent-planner-revamp.md) carries the other half: its allocator needs lookahead
or a path cost, because a node worth nothing alone but required to reach something valuable must
still be reachable.

The same suite confirms the walk reproduces roadmap 32's original finding under the flat weights —
Positional Tactics, at 341 points against the stated 371, the gap being tie-breaking rather than a
different answer.

## References

- `measurements/2026-08-01-ab-stat-weights.md` — **the numbers this task seeds**, the method, the
  disqualification rules and the measured noise floors. Read before writing any weight.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `FLAT_WEIGHTS`,
  `UNVERIFIED_STAT_KEYS`, `DAMAGE_MODEL`, and the doc comment stating exactly which half is proven.
  Its "one point of `atkPct` is one point of `critChance`" ground rule is what this task retires.
- `docs/explorations/07-damage-formula.md` — `dealt = floor(base × (1 − resist/100))` over 7,179
  hits; the resistance half needs no calibration and must not be re-derived here.
- `builds/rp-183-divine-hybrid-spear-shield.md:95` — the expert judgement a calibrated model has to
  reproduce; use it as the sanity check, not as an input.
- `packages/api/src/config/database/schemas/capture.schema.ts:288` — the `.nullsNotDistinct()`
  pattern for a unique key over a nullable column, as `capture_stat` already uses.
- `docs/gotchas.md` #2 — an exposed enum needs a shared explicit `enumName`.
- Non-negotiable 3 — domain objects never import Drizzle schemas; the calibration maps between them.

## Implement with

`/api-feature`
