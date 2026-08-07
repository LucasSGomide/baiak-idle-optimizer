# 02 — Reconcile protections and surface unweighted keys

**Roadmap:** [48](../../roadmap/48-stat-key-vocabulary-and-imbuement-flattening.md) · **Scope:** back-end · **Depends on:** 01

## Context
- `objective-weighting.vo.ts:elementOf` matches `absorb_fire` and `absorb.fire` but not
  `protectFire`, so the six rolled protections are unpriced while the talent-sourced ones are priced.
  Same stat, two spellings, one of them scoring zero.
- One spelling wins and the other becomes an alias. This is a scoring-side decision and lives in a
  different file from task 01's map, which only names keys.
- `frenzy` and `onslaught` have no counterpart in `FLAT_WEIGHTS` at all. The answer there is a
  weight, not a rename — but there is no measured weight to give them yet, so the requirement is
  that an unweighted key is *visible as unweighted* rather than silently contributing zero.
- **Do not guess a weight for `frenzy` or `onslaught`.** `Onslaught` is a fatal-blow proc worth +60%
  (`wiki/01-tiers-raridade.md:47`), and `combat_event.fatal` exists but is `false` on all 72 loaded
  captures — so the log either does not mark it or the party has none. Guessing here repeats the
  mistake roadmap 32 was opened to correct.

## Technical details
- **Back-end** — `protect*` against `absorb_*`: `objective-weighting.vo.ts:elementOf` matches
  `absorb_fire` and `absorb.fire` but not `protectFire`, so the six rolled protections are unpriced
  while the talent-sourced ones are priced. One spelling wins; the other becomes an alias.
- **Back-end** — where a rolled attribute has no counterpart in `FLAT_WEIGHTS` at all (`frenzy`,
  `onslaught`), an unweighted key must be visible as unweighted rather than silently scoring zero.
  A zero weight and an absent weight are different facts and must read differently.
- **Back-end** — no weight is invented for `frenzy` or `onslaught` in this task. They stay unpriced
  and reported.
- **Database** — none. No schema change, no migration, no seeder change; the reference data is
  already correct and complete.
- **Front-end** — none.

## Acceptance criteria
- [ ] `(unit)` `protectFire` resolves to the same weight as `absorb_fire`, and the existing
      `absorb_fire` / `absorb.fire` spellings keep scoring exactly as they did
- [ ] `(unit)` all six protections price identically under both spellings
- [ ] `(unit)` a stat key with no `FLAT_WEIGHTS` entry is reported as unweighted, distinguishable
      from a key weighted at zero
- [ ] `(unit)` `frenzy` and `onslaught` come back as unweighted and contribute nothing to the score
- [ ] `(unit)` every stat key produced by task 01's map is either priced or reported unweighted —
      none silently scores zero

## References
- `packages/api/src/domain/value-object/objective-weighting.vo.ts:73` — `FLAT_WEIGHTS`, and
  `elementOf` at :107 which is why `protectFire` scores zero and `absorb_fire` does not.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:47` — `Onslaught` is a fatal-blow proc worth +60%.
- `docs/knowledge-base/stat-weights.md` — where the unpriced protections were found.
- `docs/roadmap/32-controlled-respec-ab-runs.md` — why an unmeasured weight is not guessed.
- `docs/roadmap/40-build-model-and-stat-registry.md:74` — the blocker this discharges.
- `docs/architecture-api.md`, `docs/gotchas.md` #6.

## Implement with
`/api-feature`
