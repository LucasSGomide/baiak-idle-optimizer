# 38 — Capture data collection gaps

**Depends on:** 19 · **Status:** done · **Estimate:** 3

> **Built 2026-08-06.** Written on 2026-08-02 from measurements that disproved a premise, and it
> disproved two more of its own. Both gap paragraphs below are kept as the questions that were
> asked; each carries a block saying what the measurement found. `## As built` is the summary.

## Context

- Roadmap 32's A/B runs work. Four stats now carry measured weights
  (`docs/knowledge-base/stat-weights.md`). The exercise also found that the limiting factor is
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

> **The notification never fired, and that is the result.** The zero is real — the swings happen
> and the damage does not follow — so no weight lifts the walk through the gateway. The test still
> asserts the stall, and the consequence belongs to [33](33-talent-planner-revamp.md). *Why* the
> zero holds is still open; see [49](49-attack-speed-on-a-standalone-boss.md).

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

> **Both premises above were wrong** — see `docs/knowledge-base/stat-weights.md`, *Crit damage
> multiplier*. The base multiplier is 1.50× and both characters **do** carry crit-damage stats; the
> flattening files the rarity attribute under `critDamage` while talents say `critDmg`, and drops
> the paladin's `strike:powerful` (+40%) with every other imbuement. What is left is not a stat at
> all: the ratio swings 1.88×–2.75× by foe because the non-crit mean averages a multimodal ability
> mix. The paragraph is kept as the question that was asked, not as a finding.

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
  `docs/knowledge-base/stat-weights.md` and a weight in `stat_calibration`.

## Technical References:

- `docs/knowledge-base/stat-weights.md` — the six experiments, §4 for gap A and the crit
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

## As built

- **Both gaps were investigations that ended by disproving their own framing**, not by finding what
  they went looking for. Gap A's four candidate explanations assumed the recording was at fault; it
  was not. Gap B's premise — "no snapshot carries a `critDmg` stat" — was simply false.
- **An acceptance criterion was withdrawn rather than met**, agreed with the user: task 02 required
  the greedy walk to buy through Rapid Fire, which was only achievable by seeding a weight the data
  does not support. The lesson is that a task written *ahead* of a measurement can encode the
  expected answer as a requirement, and that requirement has to be able to lose.
- **`isExplained` earned its keep by catching us.** It was flipped true on the strength of an
  explanation that turned out to be circular — damage per attack falling by what the attack rate
  rises is an identity, not a mechanism — and flipping it back the next day was the whole cost of
  the mistake. A weight column alone would have recorded nothing and lost nothing, and also taught
  nothing.
- **A measurement can be right and its explanation wrong, and the two need separate homes.** The
  weight, interval, observable and captures were correct throughout; only the reason was wrong.
- **Gap B's real output was two defects in code, not a number**: the `critDamage`/`critDmg` key
  collision and imbuement flattening being switched off on a premise that expired. Both are
  [48](48-stat-key-vocabulary-and-imbuement-flattening.md). The crit multiplier itself turned out
  not to be measurable the way it was being measured — a ratio of two means over a multimodal
  ability mix, swinging 1.88×–2.75× by foe.
- **Both measurements had to become commands, not queries.** `make attack-reconcile` and
  `make crit-multiplier` exist because a finding nobody can re-run is a claim, and both numbers are
  load-bearing on a seeded weight. Neither has a controller; the DAOs are wired into `CaptureModule`
  and read by a CLI only.
- **Weights are context-scoped and the table cannot say so.** The zero holds for a three-character
  party on wave-paced trash. Whether it holds against a standalone boss is
  [49](49-attack-speed-on-a-standalone-boss.md), and answering it needs an encounter axis on
  `stat_calibration` the way vocation was needed for `special_tactics`.

## Open questions:

All three are answered. The record is `docs/knowledge-base/stat-weights.md` §4a and *Crit damage
multiplier*; `make attack-reconcile` and `make crit-multiplier` re-run both measurements.

- **What does `attackSpeedPct` actually do?** Partly answered, and an earlier revision of this
  line overstated it. Established: the swings are real and ~11% more frequent — the `fx.atk` frame
  and the median gap between damage bursts agree to within 10 ms — it is not a reporting gap, and
  damage per hit does not move. So hits are not scaling with swings, and why is open. The withdrawn
  claim was that damage per attack falls by what the rate rises, which is an identity rather than a
  mechanism. Carried by [49](49-attack-speed-on-a-standalone-boss.md).
- ~~**Is a zero weight even the right answer?**~~ Yes for this party on this hunt, and 33's
  allocator problem does **not** disappear with it: a greedy walk cannot cross a zero-weighted
  gateway whatever the reason for the zero. `isExplained` stays false.
- ~~**Where does the crit multiplier come from?**~~ A 1.50× base plus crit-damage stats the
  flattening mangles (`critDamage` against `critDmg`) and imbuements it drops (`strike:powerful`,
  +40%). The residual spread is not a stat: it is 1.88×–2.75× **by foe**, because the ratio averages
  a multimodal ability mix. Measuring it properly needs damage per hit on one element and one foe,
  the way §6b measured `dmg_holy`.
