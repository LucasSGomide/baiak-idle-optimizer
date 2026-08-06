# 02 — Gap A: correct the `attackSpeedPct` weight

**Roadmap:** [38](../../roadmap/38-capture-data-collection-gaps.md) · **Scope:** back-end · **Depends on:** 01

## Context

- Task 01 answers whether the +12.8% attack rate that produced 0% damage is a game mechanic or a
  reporting gap. This slice acts on that answer: if the attacks are real and only the recording of
  them is missing, the seeded weight of **0** is wrong rather than anomalous, and it gets corrected
  from the reconciled attack count instead of from `dealt` damage.
- **A consumer is blocked on it.** Since 32's task 03 shipped, the measured zero is seeded and a
  greedy DPS walk over the Paladin tree **stalls at Rapid Fire**. Rapid Fire is a gateway — the tier
  above it is unreachable without a rank — and the hand-written table only bought through it by
  scoring `attackSpeedPct` at 1 by accident. With the measured 0 the frontier dead-ends with Faith
  (`manaPct`), Rapid Fire and Vitality (`hpPct`) as the only legal points, none of which a DPS
  objective values.
- `stat-calibration-sanity.integration.test.ts` asserts that stall **deliberately**: when this gap
  closes the test fails, and that failure is the notification. Flipping it to assert the walk gets
  through is part of this task, not a surprise to handle later.
- Separate commit from 01 on purpose — 01 is a measurement that stands whatever it finds; this is the
  behaviour change that follows from it.

## Technical details

- **Back-end** — the corrected weight goes in `stat-calibration.seeder.ts`, alongside the existing
  `atkPct`, `critChance` and `dmg_holy` entries: `weight`, `intervalLow`/`intervalHigh`, `observable`,
  `measuredFrom`/`measuredTo`, `captureIds` and `isExplained`, with the reasoning in the doc comment
  the way §1, §2 and §6b carry theirs.
- **Back-end** — `isExplained` is the field that says the number reproduces *and* the mechanism makes
  sense. It only flips true if task 01 actually explained the mechanism; a corrected number with no
  explanation stays false.
- **Back-end** — `UNVERIFIED_STAT_KEYS` in `objective-weighting.vo.ts` currently lists
  `attackSpeedPct` even though it carries a measured weight, and a unit test asserts that. If the
  gap closes, that membership and its test move together.
- **Back-end** — `stat-calibration-sanity.integration.test.ts` flips from asserting `outcome:
  'stalled'` with `p_rapid` remaining, to asserting the walk buys through the gateway. Keep the doc
  comment explaining why the assertion inverted.
- **Database** — no schema change; `stat_calibration` already carries every column.
- **Docs** — `docs/knowledge-base/stat-weights.md` §4 gets the corrected weight and the derivation,
  replacing the open question.

## Acceptance criteria

- [x] `(integration)` the seeder writes an `attackSpeedPct` calibration whose weight matches the
      value derived in task 01
- [x] `(integration)` re-running the seeder leaves one `attackSpeedPct` row, not two
- [x] `(integration)` `isExplained` is true only if the mechanism was explained, false otherwise
- [ ] `(integration)` the greedy DPS walk over the Paladin tree buys through the Rapid Fire gateway
      instead of stalling, and the sanity test asserts that rather than the stall —
      **withdrawn, see below**
- [x] `(unit)` `attackSpeedPct`'s membership of `UNVERIFIED_STAT_KEYS` matches the resolved state,
      with the assertion in `objective-weighting.vo.test.ts` updated to match
- [x] `(manual)` `docs/knowledge-base/stat-weights.md` §4 states the corrected weight and how it was
      derived

### The withdrawn criterion

It rests on a premise task 01 disproved. This slice was written on the reading that *if* the attacks
were real and only the reporting missing, the zero would be an artefact and a real weight would lift
the greedy walk through the gateway. Task 01 measured the attacks as real **and fully recorded** —
ticks are one per attack, ~99% of them carry damage inside their own interval, no event kind appears
on one arm and not the other — and found the damage per attack falling 12.2% as the rate rises
12.8%, because the paladin's output is bound by what is alive to hit.

So the weight is 0 for a known reason, and no honest seeded number makes the walk buy through. The
alternative — writing a non-zero weight to satisfy the test — would put a fabricated measurement in
`stat_calibration`, which is the one thing that table exists not to hold.

What shipped instead: `stat-calibration-sanity.integration.test.ts` keeps asserting the stall, with
its doc comment rewritten to record that gap A closed *and the stall survived it*. The consequence
moves wholly onto [roadmap 33](../../roadmap/33-talent-planner-revamp.md) — a greedy allocator
cannot cross a zero-weighted gateway, and no further measurement will change that.

## References

- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — where the weight is seeded
  and where a resolved gap gets corrected; §1/§2/§6b show the doc-comment shape.
- `packages/api/src/application/read/stat-calibration-sanity.integration.test.ts` — asserts the Rapid
  Fire stall deliberately. **Closing gap A will make it fail, and that is the notification.**
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `UNVERIFIED_STAT_KEYS` and the
  note that it and the calibration table are not complements.
- `docs/roadmap/33-talent-planner-revamp.md` — carries the other half of this consequence: an
  allocator that cannot walk past a zero-weighted gateway node.
- `docs/knowledge-base/stat-weights.md` §4.
- [docs/architecture-api.md](../../architecture-api.md).

## Implement with

`/api-feature`
