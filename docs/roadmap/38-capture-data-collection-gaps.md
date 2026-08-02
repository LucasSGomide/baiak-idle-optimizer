# 38 — Capture data collection gaps

**Depends on:** 19 · **Status:** not-started · **Estimate:** 3

> **Not yet refined.** Written on 2026-08-02 from measurements that disproved a premise rather than
> from a design conversation. The list below is what is *missing*, not yet a plan for getting it.
> Run `/roadmap-plan-item` on this before `/roadmap-task-breakdown`.

## Context

- Roadmap 32's A/B runs work. Four stats now carry measured weights
  (`measurements/2026-08-01-ab-stat-weights.md`). The exercise also found that the limiting factor is
  no longer analysis but **what the capture stream records at all**.
- **The death signal split off into [35](35-party-wipes-and-death-history.md)** — that one needs a
  recording change, and 35 now owns it end to end. What is left here are two numbers that reproduce
  cleanly and make no sense, and which may well be answerable from frames already arriving. Treat
  them as investigations, not features, until one proves otherwise.

### Gap A — `attackSpeedPct` moves attacks and not damage

`p_rapid` 10 → 1 gives **+12.8% attack rate** (measured on `attack_tick.interval_ms`, essentially
zero variance) and **0% damage**. That is roadmap 32's largest open question and it cannot be
weighted until it is understood. The captures on hand cannot tell whether the extra attacks miss,
are capped, land outside the recorded window, or are recorded as something other than a `dealt`
event — the frames needed to distinguish those are not being kept.

**This now blocks a consumer, not just curiosity.** Since 32's task 03 shipped, the measured zero is
seeded and a greedy DPS walk over the Paladin tree **stalls at Rapid Fire**
(`stat-calibration-sanity.integration.test.ts`). Rapid Fire is a gateway — the tier above it is
unreachable without a rank — and the hand-written table only bought through it by scoring
`attackSpeedPct` at 1 by accident. With the measured 0, the frontier dead-ends with Faith
(`manaPct`), Rapid Fire and Vitality (`hpPct`) as the only legal points, none of which a DPS
objective values. That test asserts the stall deliberately: **when this gap is closed it will fail,
and that failure is the notification.**

### Gap B — the crit multiplier is not constant and nothing explains why

Measured over all `dealt` events with `crit` set, crit damage against the same character's
non-crit mean:

| | multiplier | crit hits |
|---|---|---|
| paladin physical | **2.46×** | 1,001 |
| paladin holy | **1.96×** | 766 |
| druid ice | 1.64× | 175 |
| druid earth | 1.54× | 33 |
| druid death | 1.54× | 42 |

No snapshot carries a `critDmg` stat for either character, so nothing in the recorded state accounts
for a paladin critting 1.5× harder than a druid, or for physical critting harder than holy on one
character with one weapon. Calibrating `critChance` into a damage weight goes through this number
(32's calibration currently reads 2.46× off the paladin's physical hits), so an unexplained 1.5×
spread is load-bearing.

## Technical Details:

- **Back-end first, not userscript.** Both gaps may already be answerable from captures on hand —
  gap A by checking whether the extra attacks show up in `attack_tick` with no matching `combatlog`
  line, gap B by looking for a stat the snapshot flattening is dropping. Exhaust that before
  proposing to record anything new.
- **Userscript** — read-only, as always. If a recording change does turn out to be needed, it is
  keeping more of what arrives, never sending a message to the game.
- **Back-end** — whatever is added must survive the existing capture pipeline unchanged: a new frame
  subtype that `capture-frame.mapper.ts` does not know is skipped, never a load failure. That
  property already exists (`parseCombatlog` returns `[]` on an unrecognised `k`) and must be kept.
- **Back-end** — versioning. `userscriptVersion` already infers a capture's userscript generation
  from which fx subtypes appear. Anything added here extends that inference rather than replacing it,
  or every capture recorded before this item becomes unreadable.
- **Database** — likely no schema at all. Neither gap obviously needs a new table; both need an
  explanation, and the deliverable may be a correction to
  `measurements/2026-08-01-ab-stat-weights.md` and a weight in `stat_calibration`.

## Technical References:

- `measurements/2026-08-01-ab-stat-weights.md` — the six experiments, §4 for gap A and the crit
  multiplier table for gap B.
- `packages/api/src/application/read/stat-calibration-sanity.integration.test.ts` — asserts the Rapid
  Fire stall deliberately. **Closing gap A will make it fail, and that is the notification.**
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — where both weights are
  seeded, and where a resolved gap gets corrected.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `attack_tick`, which is what gap A
  would be checked against.
- `docs/roadmap/33-talent-planner-revamp.md` — carries the other half of gap A's consequence: an
  allocator that cannot walk past a zero-weighted gateway node.
- `docs/roadmap/35-party-wipes-and-death-history.md` — the death signal, split out of here and since
  merged into 35 (item 39 is retired).

## Open questions:

- **What does `attackSpeedPct` actually do?** Check first whether the extra attacks appear in
  `attack_tick` with no matching `combatlog` line — that makes it a *reporting* gap rather than a
  game mechanic, and it is checkable against captures already loaded. This is the first thing to do
  and it needs no new runs.
- **Is a zero weight even the right answer for `attackSpeedPct`?** If the attacks are real and only
  the reporting is missing, the weight is wrong rather than anomalous, and 33's allocator problem
  disappears with it.
- **Where does the crit multiplier come from?** No snapshot stat explains the 1.54×–2.46× spread. It
  may be weapon-derived, element-derived, or the snapshot flattening may be dropping a key.
