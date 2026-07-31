# 03 — Stat weight calibration

**Roadmap:** [32](../../roadmap/32-controlled-respec-ab-runs.md) · **Scope:** back-end · **Depends on:** 02

## Context
- `objective-weighting.vo.ts:FLAT_WEIGHTS` is a hand-written constant. It asserts `atkPct: 1` and
  `critChance: 1` and `spellDmgPct: 1` — that one point of each is worth the same — with nothing
  behind it. Every planner in the repo ranks on that assumption.
- It is demonstrably wrong. A greedy path-cost allocation over the Paladin tree under those weights
  buys its first notable at level 371; `builds/rp-183-divine-hybrid-spear-shield.md:95` puts Double
  Shot at ~300 and Divine Caldera in the core early. The gap is the uncalibrated `atkPct` term.
- This slice turns comparison results into the replacement: a measured weight per stat key, relative
  to a chosen reference stat, carrying the pair it came from and the uncertainty on it.
- It is the item's actual deliverable. Tasks 01 and 02 exist to feed it.

## Technical details
- **Back-end** — a calibration is `stat key → relative weight`, anchored on one reference stat whose
  weight is 1 by definition. `atkPct` is the natural anchor: every damage pair below is measured
  against it.
- **Back-end** — the pairs that produce it: `atkPct` vs `dmg_holy` (the term that decides whether
  additive stats and special effects can share a scale), `critChance` vs `atkPct`,
  `attackSpeedPct` vs `atkPct`, `special_tactics` 3 vs 0, and `special_precision` on vs off.
- **Back-end** — the weight from a pair is the damage-rate ratio divided by the stat-point
  difference, using task 02's per-element delta so a `dmg_holy` pair is not diluted by physical hits.
- **Back-end** — every calibrated weight carries its confidence interval and the capture pair id it
  came from. A weight with no pair behind it stays in `UNVERIFIED_STAT_KEYS`; the two lists are
  complements and must not drift apart.
- **Back-end** — `weightFor` reads calibrated values where they exist and the hand-written constant
  where they do not, so a partial calibration is usable. Deleting `FLAT_WEIGHTS` is not in scope.
- **Back-end** — a calibrated weight must never silently widen `PlannerObjective`'s meaning: the
  objective still selects *which* stats count, calibration only sets *how much*.
- **Seeders** — the calibration lands as seeded reference data, so it is reproducible and diffable
  rather than a migration of computed numbers.
- **Database** — a calibration table keyed on stat key, holding weight, interval, source pair and
  the date measured.

## Acceptance criteria
- [ ] `(integration)` a calibration row upserted twice on the same stat key leaves one row
- [ ] `(unit)` the weight derived from a pair is the damage-rate ratio over the stat-point
      difference, computed per element rather than over total damage
- [ ] `(unit)` the anchor stat calibrates to exactly 1
- [ ] `(unit)` `weightFor` returns the calibrated weight when one exists for the stat key
- [ ] `(unit)` `weightFor` falls back to `FLAT_WEIGHTS` for a stat key with no calibration
- [ ] `(unit)` a stat key with a calibrated weight is absent from `UNVERIFIED_STAT_KEYS`, and one
      without it is present — asserted as complements, so the two cannot drift
- [ ] `(unit)` a calibrated weight carries its confidence interval and source pair
- [ ] `(integration)` the seeder is idempotent — re-running leaves the calibration unchanged
- [ ] `(unit)` a calibration derived from a pair task 02 judged not comparable is refused

## References
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `FLAT_WEIGHTS`,
  `UNVERIFIED_STAT_KEYS`, `DAMAGE_MODEL`, and the doc comment stating exactly which half is proven.
- `docs/explorations/07-damage-formula.md` — `dealt = floor(base × (1 − resist/100))` over 7,179
  hits; the resistance half needs no calibration and must not be re-derived here.
- `builds/rp-183-divine-hybrid-spear-shield.md:95` — the expert judgement a calibrated model has to
  reproduce; use it as the sanity check, not as an input.
- `docs/damage-formula-data-collection.md` — the hunting plan behind the pair list.
- `docs/gotchas.md` #2 — an exposed enum needs a shared explicit `enumName`.
- Non-negotiable 3 — domain objects never import Drizzle schemas; the calibration maps between them.

## Implement with
`/api-feature`
