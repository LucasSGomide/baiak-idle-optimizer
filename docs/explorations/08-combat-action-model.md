# 08 — The combat action model: what one action does, and what modifies it

**Depends on:** 07 · **Verdict:** closed — ability id found on the wire, ingest built by [R52](../roadmap/52-attribute-combat-events-by-missile-id.md) · **Estimate:** 7

> **Longer than the template allows, deliberately** (2026-08-06, at the user's instruction). The
> caps in `/roadmap-plan-item` assume the reader has to be sold on an idea. This one exists to stop
> the same investigation being run a third time from scratch, so every measured number that a future
> session would otherwise re-derive is written down here.

## Done — the fx diagnostic capture, and what it found

Run 2026-08-06 as capture **`Prison`**: userscript 2.4.0 with `CONFIG.fxDrop` emptied, 11,091 frames
over ~3 minutes, party of paladin (slot 1) / knight (slot 0) / druid (slot 2) against Plaguesmith,
Demon Outcast, Dark Torturer, Blightwalker and a Demon Outcast Boss. Analysed from the raw NDJSON in
`.captures/`, never from the database — the loader skips subtypes it does not know, which is what
made the run safe to take.

**Two of the three leads paid off, and the main blocker of this exploration is gone.**

### `missileId` is the ability id — the finding this doc was waiting for

Four spells pair to four missile ids **bijectively**, matched in time order across the whole
capture:

| missileId | ability | n | median offset | spread |
|---|---|---:|---:|---:|
| 38 | `exori dir san` | 32 | −3 ms | 22 ms |
| 29 | `adori mas frigo` | 41 | −3 ms | 31 ms |
| 28 | `exori dir moe` | 22 | −3 ms | 31 ms |
| 35 | `exevo tempo mas san` | 15 | −2 ms | 28 ms |

A spread of 22–31 ms over three minutes is not a correlation, it is the same event on two channels.
The counts are equal *exactly*, which is what invited the ordered match in the first place.

**The fifth id is the basic attack.** `missileId` 37 (n=81) matched no cast at all, and sits on the
paladin's own attack ticks — **79 of 81 within 200 ms, median delta 0 ms** against member 1's
`fx.atk`. That is the term `attackSpeedPct` and `critChance` are documented to scale, isolated for
the first time. Nothing in `combatlog` could do this.

Note the first attempt at this **failed** and is worth not repeating: attributing each projectile to
the *nearest preceding cast* returned `exura sio` for 37–64% of every missile id, because the
healer's 65 casts blanket the timeline. That is the same timing-inference failure this doc was
written about, reproduced in miniature. Equal counts plus ordered matching is what worked.

### The amount comes back too, via coordinates

`projectile` carries no damage — true, and beside the point. Joining `projectile(toX,toY)` to
`hit(x,y)` within 400 ms recovers the amount for **191 of 207** projectiles:

| source | n | element | median dmg | crit % |
|---|---:|---|---:|---:|
| basic attack (missile 37) | 81 | physical | 774 | 9.9% |
| `exori dir san` | 32 | holy | 932 | 12.5% |
| `exori dir moe` | 22 | physical | 808 | 13.6% |
| `adori mas frigo` | 41 | ice | 674 | 2.4% |
| `exevo tempo mas san` | 15 | holy | 1313 | 13.3% |

`exori dir moe` is **physical**, exactly like the basic attack — so element cannot separate them and
`missileId` can. That is the mixture that made the paladin's non-crit physical distribution bimodal.

### Missile ids 15 and 9 are monster ranged attacks — confirmed 2026-08-07

Open as "most likely, unconfirmed" until R52's ingest made it cheap to settle. The test is where the
damage went, and it separates cleanly:

| | hits with `targetId` 0 (the party taking damage) |
|---|---|
| **baseline** — every hit in the capture | 16.8% in *both* files |
| party ids 37 / 38 / 29 / 28 / 35 | **0.0%** — 191 of 191 and 328 of 328 landed on a mob |
| **ids 15 and 9** | **100%** (15/15) and **96%** (24/25) |

A projectile whose damage lands on the party, never on a mob, at six times the base rate, is
something shooting *at* us. Both ids also landed a hit on their destination tile **every single
time** — 19/19, 6/6 and 7/7 — so they were never a join failure.

**Which retires the "16 unmatched projectiles of 207" as a separate mystery: they are these two ids
and nothing else** (9 + 7 = 16). The join recovers the amount for every party projectile in both
captures; 191 of 207 was 191 of 191 with sixteen monster attacks counted into the denominator.

Not modelled. `source_kind` describes what a *party* member did, and "which monster ability hit us"
is a different question with its own vocabulary — worth an item if damage-taken analysis ever needs
it. The two ids stay out of `missile_ability` on purpose.

### `targetId` is a clean per-mob identity

1,323 hits matched unambiguously to `combatlog` entries on `(amount, element, crit)` within 500 ms.
**Zero target ids span two foe names.** Five display names resolve to **70 distinct mobs**: 20 Demon
Outcasts, 18 Dark Torturers, 18 Plaguesmiths, 13 Blightwalkers, 1 boss. Every `count(distinct
foe_name)` in this doc is confirmed an undercount. `targetId` 0 is the party's own damage taken.

### `effectId` does not partition, and it is the expensive one

Effect ids 12, 42 and 46 recur across nearly every cast — party members' effects overlap and damage
effects fire per target. It was **7,074 of 11,091 frames (64%)** for no attribution value. Dropped,
now on a measurement rather than an assumption.

### `fx.death` is the death animation, and is unrelated to death damage

65 frames, keys `t,x,y` only, against exactly 65 `combatlog` entries with `killed=true`. Confirmed
redundant and dropped. It has **nothing to do with death-element damage**, which is a weapon proc:
the druid's underworld rod fired **42 death hits against 42 swings, 1:1, median delta 0 ms**, damage
137–243 — landing inside [07](07-damage-formula.md)'s measured 173.3–222.2 normalised range for that
rod. The druid's 41 *earth* hits are the spell (`exevo gran mas tera`, 10 casts × ~4 targets), not
the weapon. Doc 07's fourth damage source, now visible per swing instead of inferred.

### What shipped

`fxDrop: ['effect', 'death']` at userscript **2.6.0**. Kept costs 17% of frames where all four cost
~80%.

### What this does NOT solve

**Projectiles only exist for things that fly.** The paladin's basic attack has one; the druid's rod
swing produced **no projectile at all**, and the knight is melee so it will not either. The druid is
still solvable — its death-element proc is 1:1 with its swings, as above. So `missileId` solves
basic-attack attribution for the **paladin**, which is the character
[R49](../roadmap/49-attack-speed-on-a-standalone-boss.md) needs, and not in general.

**The knight stays unattributed, and the weapon element does not rescue it.** He runs a cobra axe,
`8` physical + `44` ice. Checked on the hypothesis that the ice proc would mark his swings the way
the druid's rod marks hers. It does not, and the contrast is the finding:

- **The druid's rod procs per SWING** — 42 death hits against 42 attack ticks. Her spells are
  ice/earth and carry no death, so death *is* the basic-attack marker.
- **The knight's axe procs per HIT** — 255 ice against 255 physical, and the pairing is exact in
  every one of the 127 frames (`phys=1 ice=1` ×77, `phys=2 ice=2` ×20, `phys=3 ice=3` ×11, …). His
  `exori` spells are physical too, so the axe element rides them as well and marks nothing.

A weapon element is a basic-attack marker **only when the character's spells do not share its damage
type.** That is a property of the build, not of weapons, and it should not be generalised.

Burst size does not separate them either: single-hit frames are 66/77 near a swing but also 50/77
near a cast, because the knight's 2000 ms swing period and his `exori` cooldowns beat together —
the exact period collision this doc warns about under *Capture design*.

Worth carrying to [07](07-damage-formula.md): the knight's physical median is **76** against an ice
median of **632**, a ratio of 8.8× where the axe's own `8/44` implies 5.5×. Nearly all of his output
is the weapon element, and the gap between 5.5 and 8.8 is a calibration point for his ice modifiers.

### Next

1. ~~**Ingest.**~~ **Built by [R52](../roadmap/52-attribute-combat-events-by-missile-id.md),
   2026-08-07.** `combat_event` carries `source_kind`, `ability_id` and `foe_instance_id`; the
   loader keeps `projectile` and `hit`; the pairings live in a seeded `missile_ability` table.
   Re-checked against `.captures/70cc338d…`, the first file recorded under 2.7.0: **328 of 353
   projectiles attributed** — 142 basic and the four spells at 63/55/41/27, every bijection exact —
   with ids 15 and 9 refused, and every attributed projectile finding its hit.
2. **Re-run the attack-speed measurement on paladin basic attacks alone.** The question that started
   this.

**Sample-size caveat, stated once and meant:** this is one ~3-minute capture. The *mechanism* is
proven — a 3 ms pairing over three minutes is not luck. The per-source damage and crit numbers are
on n=15–81 and are **not** measurements.

## Context

- **[07](07-damage-formula.md) asks how big a hit is. This asks what produces hits at all, and how
  many.** 07 proved resistance exactly and got blocked on the *base roll*. This is the other half:
  given a character acts, how many `dealt` entries does one action generate, against how many
  targets, and which stats multiply which part.
- **Two roadmap 38 measurements produced numbers that reproduce and explanations that did not
  survive review.** `attackSpeedPct` measured 0% damage per point while the stat provably works; the
  crit multiplier measured 1.03×–2.39× across characters with nothing recorded to explain the
  spread. Both were declared explained and both explanations were withdrawn.
- **They failed the same way, and that is the finding.** Every per-action number available today is
  a **ratio of two means over an unknown mixture of abilities**. "Damage per attack" mixes basic
  hits with spell hits. "Crit damage ÷ non-crit damage" mixes them too, which is why it drifts
  1.88×–2.75× by monster on one character with one weapon. Neither is a property of the build.
- **`combatlog` does not carry the source.** Verified over 130,850 recorded `dealt` entries: an
  entry has `k, voc, foe{kind,name}, amount, el, crit, fatal, killed, mana, hp, target` and nothing
  that names the ability. Still true, and it is why every capture taken before 2026-08-06 can only
  be attributed by timing.
- **~~But the recorder is a filter~~ — and it was, and that was the whole problem.** `missileId` and
  `targetId` were being dropped before storage, each dismissed for not carrying damage numbers and
  neither ever assessed for carrying *identity*. The `Prison` capture settled it: see the section
  above. Attribution is now a recorded fact for ranged sources rather than an inference.
- **Timing inference breaks in a specific, reproducible way.** On the `p_rapid` 1 arm the paladin's
  swing period is 1951 ms and its effective attack-spell cadence is ~2000 ms. The two beat against
  each other, so a 300 ms cast window catches **82%** of physical hits on that arm and **49%** on
  the `p_rapid` 10 arm — with identical cast counts. The window is measuring the period ratio, not
  the source.
- The user's objection is the right one and is unresolved: *"attack speed means I hit more times per
  second, it should by default increase damage."* It does not, and no explanation on the table
  accounts for the full size of the gap.

## Technical Details:

- **Capture design — the single-ability run.** The only reliable way to separate sources is to
  remove the mixture at the source rather than model it. Slot exactly one attack spell and record;
  then slot none and record. A no-rotation run is the clean read of the basic attack, which is
  precisely the term `attackSpeedPct` and `critChance` are documented to scale.
- **Capture design — the standalone boss.** Single target for minutes, so hits per action is not
  confounded by how many monsters are alive, and the fight is long enough for two cadences to be
  told apart by period. [R50](../roadmap/50-load-wave-less-boss-captures.md) must land first —
  boss-mode captures currently load as zero combat events.
- **Capture design — avoid period collisions.** Any A/B where the swing period lands near the cast
  period is unreadable by timing. Check `1000/interval_ms` against the rotation's effective cadence
  *before* recording, and pick ranks that keep them apart.
- **Analysis — hits per action, not damage per action.** Damage per action is total damage over an
  action count, which is an identity when the total is what is being tested. Count the discrete
  `dealt` entries an action produces, and report damage per *hit* separately. Roadmap 38's withdrawn
  conclusion is the worked example of getting this wrong.
- **Analysis — burst grouping is biased by the thing under test.** Grouping hits at a fixed 400 ms
  gap splits a fast arm's swings more often than a slow arm's (measured: 25th-percentile burst gap
  1204 ms fast against 1807 ms slow). Any burst threshold must be validated against both arms or
  derived from the arm's own period.
- **Back-end** — `combat_event` gains a nullable `source_kind` (`basic | spell | weapon_element`)
  and a nullable ability id. Still nullable, but for a changed reason: attribution is now *recorded*
  for ranged sources and remains *absent* for melee ones, so a knight's hit must stay unattributed
  rather than be guessed into a bucket, exactly as `character_id` already is.
- **Back-end** — the loader must stop skipping `projectile` and `hit`, and the `userscriptVersion`
  inference must be extended so a 2.6.0 capture is not misread as 1.2.0.
- **Userscript** — **done.** `fxDrop: ['effect', 'death']` at 2.6.0. Keeping more of what already
  arrives was the one recording change this project's rules allow, and it turned out to be the
  difference between measuring attribution and inferring it.
- **Database** — a per-mob target id becomes storable for the first time; "targets per action" stops
  being a `count(distinct foe_name)` undercount.

### Technical References:

- [07](07-damage-formula.md) — resistance proven exactly (`dealt = floor(base × (1 − resist/100))`,
  7,179 hits); the four damage sources; and its own note that the 400 ms cast window "is unreliable
  in dense captures". This doc is that note, taken seriously.
- `docs/knowledge-base/stat-weights.md` §4 and §4a — the `attackSpeedPct` measurement, the withdrawn
  explanation, and what survived it.
- `docs/knowledge-base/stat-weights.md`, *Crit damage multiplier* — the per-foe spread and the
  multimodal non-crit distribution.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:160` — Crit / Attack Speed / Frenzy / Onslaught /
  Execute scale **the basic hit**, "dead when the basic hit is a rounding error next to your
  spells". The single most load-bearing sentence for this exploration, and it went unread through
  two investigations.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:46` — a crit is **+50% base**, and `Crit Damage`
  stacks on top.
- `docs/knowledge-base/wiki/07-magias.md:132` — paladins run from the same rotation bar the casters
  use; :14 caps it at **4 slots**. Five distinct spell words are recorded across the `p_rapid` runs,
  so either the bar changed mid-session or heals sit outside it — unchecked, and it matters for any
  run that claims a controlled rotation.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `combat_event` (no source column),
  `cast_event` (`words`, `cd_ms`, `gcd_ms`), `attack_tick` (`interval_ms`).
- `packages/api/src/entry-point/cli/reconcile-attack-ticks.cli.ts` — `make attack-reconcile`.
- `packages/api/src/entry-point/cli/measure-crit-multiplier.cli.ts` — `make crit-multiplier`, with
  its by-foe read, which is what exposed the mixture.
- [R49](../roadmap/49-attack-speed-on-a-standalone-boss.md) — the measurement this would make
  interpretable. [R50](../roadmap/50-load-wave-less-boss-captures.md) — the ingest both need.
- [R07](../roadmap/07-rotation-analysis.md) — the same split approached from the rotation side.
- [R43](../roadmap/43-damage-formula-collection-and-fit.md) — the designed-capture programme; these
  runs should be recorded in the same session rather than as a separate errand.

## Blockers:

- ~~**No ability id exists in `combatlog`.**~~ **Resolved 2026-08-06 for ranged sources.** It was
  never the same claim as "not on the wire", and the wire has it: `fx.projectile.missileId` pairs to
  the ability at −3 ms. Recorded from userscript 2.6.0 onward; the 72 captures taken before it
  cannot be back-filled, because the frames were dropped before storage.
- **Melee basic attacks still have no id.** The replacement blocker, and narrower: no
  projectile is emitted for them. The knight's 255 physical / 255 ice entries against 70 swings and
  72 `exori` casts are unseparated. The paladin — the character R49 needs — is solved.
- ~~**Nothing is attributed until the ingest lands.**~~ **Resolved 2026-08-07 by R52.** The loader
  keeps both subtypes and writes the attribution; a hit it cannot attribute stays null.
- ~~**`fatal` is never set.**~~ Resolved while writing this: 0 of 130,850 dealt hits carry it
  because **no gear rolls Onslaught**. `snapshot_equipment_attr` has 85 `Crit Chance`, 61 `Attack
  Speed`, 19 `Frenzy`, 18 `Execute` and 14 `Crit Damage` rolls, and zero Onslaught, which is exactly
  what `tools/socket-capture/internals.md:94` predicts — "a fact about the gear, not a capture
  failure". Onslaught cannot be measured until a piece rolls it, and nothing is missing meanwhile.
- **The basic-attack share is unknown and the fit is fragile.** Solving two equations across the
  `p_rapid` arms for hits-per-swing and hits-per-cast puts the basic attack near 40% of the
  paladin's physical hits, predicting roughly +4–5% damage from 11% more swings against the −0.2%
  measured. Two equations, two unknowns, one truncated capture: an order-of-magnitude hint, not a
  result.
- **Boss captures do not load** ([R50](../roadmap/50-load-wave-less-boss-captures.md)), which
  removes the single-target case from the toolkit until it lands.
- **Snapshot stats are incomplete in ways that matter here**
  ([R48](../roadmap/48-stat-key-vocabulary-and-imbuement-flattening.md)): imbuements contribute
  nothing to the flattened vector, and 14 of 32 rolled attributes land on keys nothing prices. Any
  fit run before 48 is fitting against a modifier vector known to be missing terms — including
  `strike:powerful`, worth +40% crit damage.

## Findings

Established so far, all re-runnable from the local database.

**The stat works; the damage does not follow.** `p_rapid` 10 → 1 moves `attackSpeedPct` 15 → 1.5.

| | `p_rapid` 10 | `p_rapid` 1 |
|---|---|---|
| declared interval (`attack_tick.interval_ms`, zero variance) | 1724.1 ms | 1951.2 ms |
| median gap between `fx.atk` frames | 1805 ms | 2007 ms |
| median gap between **damage bursts** (combat log only) | **1796 ms** | **1999 ms** |
| physical hits per second | 1.547 | 1.512 |
| damage per physical hit | 448 | 453 |
| physical dps | 683.6 | 685.1 |

The third row is the important one: it is derived from damage timing and touches no status frame,
and it agrees with the frame to within 10 ms. **Swings really are ~11% more frequent.** Not a
display bug, not a game bug, not a reporting gap — no `combat_event` kind appears on one arm and not
the other, segments are 298 s on both, and wave counts (17–20) and durations (14.5 s / 14.6 s trash)
are unmoved.

Damage per hit is flat, so the shortfall is entirely in **hits per swing**, and that is unexplained.

**Withdrawn, and worth not re-deriving.** "Damage per attack falls 12.2% as the rate rises 12.8%,
product 0.990" is an arithmetic identity — damage per attack *is* total damage over attack count.
"Empty attack intervals stay at ~1% so the swings do not whiff" is unusable — the interval is ~1.8 s
wide and catches spell damage.

**The rotation is identical across arms**, so it is a valid control, and it is large: per
five-minute run the paladin casts `exori dir san` 60–65 (cd 4000 ms), `exori dir moe` 34–42
(4000 ms), `exori gran con` 14–18 (8000 ms), plus `exura gran san` and `exevo mas san`. Against
~120 swings, spells and swings are the same order of magnitude — the basic hit is *not* obviously a
rounding error here, which is why the wiki's rule does not close the gap on its own.

**Crit: the base is 1.50× and the recorded sources are real, but the measure is a mixture.**

| | measured | crit hits | recorded crit-damage sources |
|---|---|---|---|
| paladin physical | 2.391× | 1,403 | talent `critDmg` 4.5 + rarity `critDamage` 1.5 + `strike:powerful` +40% |
| paladin holy | 2.250× | 1,181 | same |
| druid earth | 1.665× | 38 | talent `critDmg` 2.0 |
| druid death | 1.552× | 59 | same |
| druid ice | **1.518×** | 222 | same |
| knight physical | 1.032× | 22 | none |

The druid is exact: 1.50 + 0.02 predicted, 1.518 measured on 222 crits. The paladin is not:
1.50 + 0.045 + 0.015 + 0.40 predicts 1.96 against 2.25–2.39 measured. And within the paladin's own
physical hits the ratio runs **1.88× (Dread Intruder) to 2.75× (Lost Soul)**, which no stat can
produce — resistance cancels in a ratio. The non-crit damage distribution against a single foe is
visibly bimodal (a 300–500 cluster and a 600–900 one), which is the mixture showing through.

Overall crit rate across every capture: **3,587 of 130,850** dealt hits, 2.74%.

**Boss waves inside hunt captures cannot settle any of this**: 8 boss waves on one arm against 4 on
the other, and damage-per-attack and dps disagree in sign (−6.0% and −2.2% boss, −10.2% and +3.5%
trash). Standalone boss runs are the sample that would work.

## The recorder was a filter, and that was the whole problem

Put 2026-08-06, answered the same day. Kept as the record of *why* the question went unasked through
two investigations, because the failure mode is reusable.

`tools/socket-capture/baiak-socket-capture.user.js` dropped, **before anything was stored**, so none
of it is recoverable from the 72 captures already on disk:

| Dropped | Fields | Recorded reason | Verdict after `Prison` |
|---|---|---|---|
| `fx.effect` | `effectId` `x` `y` | "sprite id only" — 115,570 frames per 15 min | **stays dropped**, now measured: partitions nothing, 64% of frames |
| `fx.projectile` | `missileId` `fromX/Y` `toX/Y` | "no amount attached" | **wrong — now kept.** `missileId` is the ability id |
| `fx.hit` | `targetId` `amount` `crit` `element` | "subsumed by `combatlog`" | **wrong — now kept.** `targetId` is a per-mob id |
| `fx.death` | `x` `y` | equals `combatlog`'s `killed` count | **stays dropped**, confirmed 65 = 65 |
| protocol 14/15 | `@colyseus/schema` state patches | needs the room schema; highest volume on the wire | unchanged |
| type `chat` | global player chatter | no combat data | unchanged |

**Every one of those verdicts was reached by asking "does it carry damage numbers we do not already
have?" None was reached by asking "does it carry *identity* we do not have?"** Both wrong verdicts
were *correct answers to the question that was asked*. That is the transferable lesson: a filter
justified against one purpose silently becomes a filter against every later purpose, and the
justification keeps reading as sound because it was.

The cost of not asking: two investigations (roadmap 38 gaps A and B) produced numbers that reproduce
and explanations that did not survive review, both failing on a mixture that the dropped frames
would have resolved.

**One constraint carried forward, not yet discharged:**

- **`userscriptVersion` inference must be extended, not replaced.** The loader infers a capture's
  generation from which `fx` subtypes appear (`capture-frame.mapper.ts`): seeing any dropped subtype
  dates a capture to v1.2.0. A 2.6.0 capture contains `projectile` and `hit`, so it is still
  **misread as 1.2.0**.

  **Still latent after R52, and deliberately.** The ingest gates on `recorder_fx_drop` — what the
  recorder said it discarded — rather than on the version, so a misdated 2.6.0 capture attributes
  correctly anyway and nothing branches on the field. Declared beats inferred from 2.7.0 onward,
  which is the only generation the inference gets wrong. Fixing it would mean re-dating captures on
  a lookup table somebody has to keep correct forever, which is the thing `recorder_fx_drop` was
  added to avoid.

**If the leads pay off**, the `source_kind` / `cast_event_id` columns sketched above stop being
inference and become recorded fact, and both roadmap 38 gaps become measurable rather than
estimable. **If they do not**, this section is the record that the wire was checked properly, and
the single-ability capture design is the only route left.

`__baiakCapture.stats.byFx` counts every subtype *before* the denylist is applied, so a live session
can confirm which subtypes are arriving without recording anything at all. That is the zero-cost
first step.
