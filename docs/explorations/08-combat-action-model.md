# 08 — The combat action model: what one action does, and what modifies it

**Depends on:** 07 · **Verdict:** viable, not yet spiked · **Estimate:** 7

> **Longer than the template allows, deliberately** (2026-08-06, at the user's instruction). The
> caps in `/roadmap-plan-item` assume the reader has to be sold on an idea. This one exists to stop
> the same investigation being run a third time from scratch, so every measured number that a future
> session would otherwise re-derive is written down here.

## Pick up here — the fx diagnostic capture

Agreed 2026-08-06, not yet done. Everything else in this doc waits on the answer, and it is ~15
minutes of work. Full reasoning in *The recorder is a filter* at the bottom.

1. **Free, no recording.** Open the game with the userscript installed, then in the console:
   `__baiakCapture.stats.byFx`. It counts every `fx` subtype *before* the denylist, so this confirms
   which of `effect` / `projectile` / `hit` are actually arriving. If one is absent, stop — there is
   nothing to keep.
2. **Diagnostic build.** In `tools/socket-capture/baiak-socket-capture.user.js` set
   `CONFIG.fxDrop: []` and **bump `@version`** (auto-update only fires when it rises). Keep
   `skipTypes: ['chat']` as-is.
3. **Record 2–3 minutes** on any ordinary hunt, named something like `fx diagnostic`. Short on
   purpose: `effect` alone runs ~115k frames per 15 minutes.
4. **Inspect the raw NDJSON** in `.captures/`, not the database — the loader skips subtypes it does
   not know, which is the property that makes this safe and also means the new fields will not
   appear in any table. The three questions:
   - does `fx.projectile.missileId` take a small number of distinct values that line up with the
     spells in `fx.cd` plus one more for the basic attack?
   - does `fx.effect.effectId` do the same?
   - does `fx.hit.targetId` distinguish two mobs sharing a display name?
5. **Revert or narrow `fxDrop`**, bump `@version` again. A permanent change is only justified if
   step 4 says yes, and even then `effect` may be too expensive to keep at full rate.

If any of the three answers is yes, the attribution this whole exploration is blocked on becomes a
recorded fact rather than an inference, and roadmap 38's two gaps become measurable. If all three
are no, the single-ability capture design is the only route left and this doc says so.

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
  that names the ability. So attribution from *what is stored today* can only be inferred from
  timing — and the inference is what breaks.
- **But the recorder is a filter, and the filtered frames were never checked for identity.**
  `fx.projectile.missileId`, `fx.effect.effectId` and `fx.hit.targetId` are all dropped before
  storage, each dismissed for not carrying damage numbers. None was assessed for carrying an ability
  or target id. **See the final section — it is the cheapest thing here and it may remove the main
  blocker.**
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
- **Back-end** — if a source can be attributed reliably, `combat_event` gains a nullable
  `source_kind` (`basic | spell | weapon_element`) and a nullable `cast_event_id`. Nullable because
  attribution is inference: a hit that cannot be attributed must stay unattributed rather than be
  guessed into a bucket, exactly as `character_id` already is.
- **Back-end** — no attribution is written until a controlled run validates the rule against a
  capture where the answer is known by construction (single-spell, or no-spell).
- **Userscript** — read-only, as always. **Start here**: a two-to-three minute diagnostic capture
  with `CONFIG.fxDrop` emptied, to find out whether the dropped subtypes carry ability or target
  identity. Keeping more of what already arrives is the one recording change this project's rules
  allow, and it is the difference between measuring attribution and inferring it.
- **Database** — none until a rule is validated.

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

- **No ability id exists in `combatlog`.** Confirmed over 130,850 `dealt` entries across every
  capture in `.captures/`. **This is not the same as "not on the wire"** — see *The recorder is a
  filter* below, which is the first thing to check and may remove this blocker entirely.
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

## The recorder is a filter, and that may be the whole problem

Added 2026-08-06, and it is the first thing to test.

`tools/socket-capture/baiak-socket-capture.user.js` does not record everything. It drops, **before
anything is stored**, so nothing here is recoverable from the 72 captures already on disk:

| Dropped | Fields | Recorded reason for dropping |
|---|---|---|
| `fx.effect` | `effectId` `x` `y` | "sprite id only" — 115,570 frames per 15 min |
| `fx.projectile` | `missileId` `fromX/Y` `toX/Y` | "no amount attached" |
| `fx.hit` | `targetId` `amount` `crit` `element` | "subsumed by `combatlog`" |
| `fx.death` | `x` `y` | equals `combatlog`'s `killed` count |
| protocol 14/15 | `@colyseus/schema` state patches | needs the room schema; highest volume on the wire |
| type `chat` | global player chatter | no combat data |

**Every one of those verdicts was reached by asking "does it carry damage numbers we do not already
have?" None of them was reached by asking "does it carry *identity* we do not have?"** That is the
question this exploration turns on, and it has never been put.

Three specific leads, in order of how directly they would answer it:

- **`fx.projectile.missileId`.** A crossbow bolt and a holy spell missile are different sprites. If
  `missileId` differs by ability, it *is* the ability id the protocol was said not to have — and
  `fromX/Y`→`toX/Y` gives the target as coordinates on top. Dismissed for having "no amount", which
  is true and beside the point.
- **`fx.effect.effectId`.** Same argument, larger volume: spells render distinct impact effects. At
  115,570 frames per 15 minutes it is the most expensive to keep and potentially the most
  discriminating.
- **`fx.hit.targetId`.** `combatlog` identifies a foe only by **display name**, so two Cobra Scouts
  in one wave are indistinguishable. `targetId` is a per-mob id. Every "targets per action" figure
  in this doc — including the 1.75/1.89 foes-per-swing above — is a `count(distinct foe_name)` and
  therefore an **undercount**. `internals.md` proved `hit` was a strictly poorer *damage* source and
  was right; it never claimed the target ids were redundant, and they are not.

**The test is cheap and does not need a permanent change.** Record two or three minutes with
`CONFIG.fxDrop` emptied, on a hunt, then inspect whether `effectId`/`missileId` partition cleanly by
ability and whether `targetId` tracks individual mobs. Two or three minutes bounds the volume
problem — the 80% figure is about hour-long captures, not a diagnostic.

Two constraints on doing it:

- **Bump `@version`.** The header is explicit that auto-update fires only when the version rises and
  that a behaviour change leaving it alone ships to nobody. A diagnostic build is still a behaviour
  change.
- **Mind `userscriptVersion` inference.** The loader infers a capture's userscript generation from
  which `fx` subtypes appear. A capture containing `effect`/`projectile`/`hit` will not look like
  any existing generation, and that inference must be extended rather than replaced or every earlier
  capture becomes unreadable.

**If the leads pay off**, the `source_kind` / `cast_event_id` columns sketched above stop being
inference and become recorded fact, and both roadmap 38 gaps become measurable rather than
estimable. **If they do not**, this section is the record that the wire was checked properly, and
the single-ability capture design is the only route left.

`__baiakCapture.stats.byFx` counts every subtype *before* the denylist is applied, so a live session
can confirm which subtypes are arriving without recording anything at all. That is the zero-cost
first step.
