# 04 — Measure both arms and write up §4b

**Roadmap:** [49](../../roadmap/49-attack-speed-on-a-standalone-boss.md) · **Scope:** back-end · **Depends on:** 03

## Context
- This is where the item's question gets an answer: if `attackSpeedPct` is non-zero against a
  standalone boss, the seeded 0 is not a weight but a weight *in one context*. If it is zero again,
  the rotation explanation is wrong too and §4a's open question narrows rather than closes.
- §4a's first explanation — damage per attack falling by what the rate rises — was withdrawn as an
  arithmetic identity. A measure that cancels out exactly is arithmetic, not a mechanism; the
  algebra gets checked before anything is called explained.
- The crit multiplier comes free here. A boss fight is single-target and single-ability-mix, which
  is the controlled sample gap B concluded the multiplier actually needs.
- The write-up is the deliverable, not a side effect. §4a's closing caveat — "a solo character, or
  one whose damage is not target-limited, is untested" — is either struck or confirmed by name.
- Whether task 05 happens at all is decided here. The roadmap is explicit: do not add the context
  column before the measurement says it is needed.

## Technical details
- **Analysis** — pool by summing damage and summing segment seconds, never by averaging per-run
  rates. Intervals use the **between-run** spread; the `1/√n` counting model runs about half the
  real width and must not be used on its own.
- **Analysis** — report `amountPerTick`, the `basic`-only `amountPerTick`, `emptyTickShare` and
  `unmatchedShare` for both arms. If `emptyTickShare` climbs on the fast arm, the extra attacks are
  being wasted for a different reason and the answer is not simply "it pays here".
- **Analysis** — `make crit-multiplier <boss capture ids>` on the same files, for free. A boss fight
  is single-target and single-ability-mix, which is the controlled sample gap B concluded the crit
  multiplier actually needs.
- **Analysis** — **boss HP and defence scaling is unexplained** (doc 12's blocker: measured ~9.45×
  base against no combination of the published multipliers). It does not block measuring a *ratio*
  between two arms on the same boss, but it does block turning that ratio into a predicted damage
  number — §4b states the ratio and must not state an absolute.
- **Analysis** — noise floor: damage **per hit** carries a 1.2% per-run CV, so four runs a side
  resolves ~1.7%. The rotation model predicts ~+5%, which is inside reach; a null has to be stated
  as a bound, not as a zero.
- **Back-end** — extend the `attackSpeedPct` row's provenance in
  `stat-calibration.seeder.ts`: the boss capture ids, and a scoping comment that says what context
  the 0 was measured in. `isExplained` flips only if the mechanism is understood, not if a number
  merely reproduces.
- **Docs** — a new §4b in `docs/knowledge-base/stat-weights.md`, the *Open questions* entry
  updated, and §4a's closing caveat struck or confirmed.

## Acceptance criteria
- [ ] `(manual)` `make attack-reconcile` over both arms, pooled per §*Method*, with the pooled and
      `basic`-only damage per attack, `emptyTickShare` and `unmatchedShare` recorded for each side
- [ ] `(manual)` `make crit-multiplier` over the same captures, and its result written into the
      crit-multiplier section
- [ ] `(manual)` §4b states the effect as a **ratio** between the two arms with between-run bounds,
      never as a predicted absolute damage number, and any null is stated as a bound against the
      ~1.7% floor rather than as a zero
- [ ] `(manual)` §4a's "solo or not target-limited is untested" caveat is struck or confirmed by
      name, and *Open questions* #1 is updated
- [ ] `(manual)` §4b states in one sentence whether the weight differs by encounter, which is the
      gate task 05 is conditional on — the context column is not added before this says it is needed
- [ ] `(integration)` the seeder still upserts to one `attackSpeedPct` row after re-running, with
      the boss capture ids present in `capture_ids`
- [ ] `(unit)` `attackSpeedPct` stays in `UNVERIFIED_STAT_KEYS` while `isExplained` is false

## References
- `docs/knowledge-base/stat-weights.md` §4 and §4a — the reconciliation, the four ruled-out
  explanations, and the scoping sentence this item exists to settle.
- `docs/knowledge-base/stat-weights.md` §*Method*, *Measure the direct observable*, *Noise floors*.
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — the `attackSpeedPct`
  entry and its scoping comment.
- `packages/api/src/domain/value-object/stat-calibration.vo.ts` — `spansZero`, and why an absent
  interval is not treated as spanning zero.
- `Makefile` — `attack-reconcile`, `crit-multiplier`.
- `docs/roadmap/38-*` gap B — the controlled sample the crit multiplier needs.

## Implement with
`/api-feature`
