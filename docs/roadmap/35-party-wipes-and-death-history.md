# 35 — Deaths: collection, wipes and history

**Depends on:** 04, 19 · **Status:** not-started · **Estimate:** 6

> **Not yet refined.** Written while breaking down 34, then merged with
> **39 — Collect death measurement** on 2026-08-02: 39 owned getting a death signal recorded at all
> and this item owned what to do with it, and there is nothing to do with a signal that does not
> exist. One item, one grilling. Run `/roadmap-plan-item` before `/roadmap-task-breakdown`.
> Number 39 is retired and never reused.

## Context

- Dying costs money and nothing in this repo records it. A run that wiped is a run whose gold and xp
  rates are wrong, and no listing, report or comparison says so.
- **A death is a party wipe, not a character dropping.** The game records a per-character history of
  these, called a *wipe*, and losing gold is attached to it. This is the operator's account of the
  game's own model and it is the single most important thing about this item: it means the obvious
  signal in the capture data is measuring something else.
- **Nothing in the capture data records a character going down.** Not a flag, not a column, not a
  frame. So this item starts at collection, not at analysis.
- The second value at stake is `special_gift_of_life`, which survives one lethal hit per 60 seconds.
  Its worth is not a damage figure — it is entirely a function of how often you would otherwise go
  down, so no respec A/B run can measure it. Only a hazard rate can, and
  [32](32-controlled-respec-ab-runs.md) dropped that scope for exactly that reason.

### The `hp = 0` signal is not a death — measured 2026-08-02

Both halves of this item were originally written on the assumption that a `taken` event reaching
`hp = 0` was a character being knocked down. **Across 62,890 combat events it is the opposite.**

| vocation | `taken` | `hp = 0` | `mana > 0` | `hp = 0` **and** `mana > 0` |
| --- | --- | --- | --- | --- |
| druid | 1,555 | 1,487 | 1,508 | **1,487** |
| knight | 21,534 | 0 | 0 | 0 |
| paladin | 1,396 | 15 | 15 | **15** |

On a `taken` event `amount` is always null and `hp` is **the damage that landed on the HP pool**, not
the health remaining — `combat-event.entity.ts:31` says so outright ("`taken` has no `amount`").
Every single `hp = 0` row also has `mana > 0`: a mana shield absorbing the hit. The druid was not
dropping 1,487 times, it was shrugging off 1,487 hits. And the knight — the tank, the one character
that would actually go down — has **zero** such rows in 21,534 events, with a minimum of 1.

Everything else was checked and is also empty:

- `combat_event.fatal` is `false` on all 62,890 rows, and it marks a **foe** dying in any case.
- No `death`, `wipe` or equivalent column on `capture_stat` or `wave_stat`, and no table holds one.
- The `fx` `death` subtype is not it either. The userscript's `fxDrop` denylist
  (`baiak-socket-capture.user.js:98`) already records that it "exactly equals combatlog's `killed`
  count, and carries only x/y" — it is a **monster** dying, and dropping it is correct.

### Two grains, both real

A character reaching 0 HP is what `special_gift_of_life` prevents, so it is the right grain for
weighting that node. A wipe is what costs gold and ends a run, so it is the right grain for "is this
build safe for this hunt". Collapsing them into one number answers neither — and `death` is now an
ambiguous word in this domain, so settling the naming is part of the work, not a detail after it.

## Technical Details:

- **Userscript** — start by finding out what the game emits that we discard. `fxDrop` is a denylist
  by design and `stats.byFx` counts every subtype **before** dropping it
  (`baiak-socket-capture.user.js:218`), so a recording session where the party deliberately wipes
  answers the whole question with **no code change at all**. Do that before proposing anything.
- **Userscript** — read-only, as always. This is answered by keeping more of what arrives, never by
  sending a message to the game.
- **Back-end** — find the game's wipe history. `characters.list` is a tRPC read
  (`baiak-game.http.adapter.ts:80`); the wipe history is presumably a sibling procedure, and reading
  it is one more query on the same client. Much of this item depends on what it returns.
- **Back-end** — the history is authoritative and needs no inference, but it is *character* state,
  not capture state: it says wipes happened, not that they happened during a given recording. Tying
  a wipe to a capture means matching on time, the same way `character_snapshot` already brackets.
- **Back-end** — whatever new signal gets recorded must survive the existing pipeline unchanged: an
  unrecognised frame subtype is skipped, never a load failure. `parseCombatlog` already returns `[]`
  on an unknown `k` and that property must be kept.
- **Back-end** — versioning. `userscriptVersion` infers a capture's generation from which fx subtypes
  appear; anything added here extends that inference rather than replacing it, or every capture
  recorded before this item becomes unreadable.
- **Back-end** — once the per-character signal exists, the read is a hazard rate: knock-downs per
  hour by character, vocation and hunt, over the homogeneous segment defined by
  [32 task 01](../tasks/32-controlled-respec-ab-runs/01-homogeneous-segment-damage-rate.md) so the
  denominator matches every other rate already reported. Consecutive events inside one 60-second
  window count once — the value being estimated is how often the node's cooldown would actually fire.
- **Back-end** — gold lost per wipe, if the history carries it. That is the number that makes a wipe
  cost something comparable to a damage rate.
- **Back-end** — both reads grouped by character, vocation and hunt. A level-140 knight and a
  level-261 paladin do not go down at the same rate and averaging them answers nobody.
- **Database** — no schema until the collection question is answered, and no column called `death`
  alone. Keep the wipe grain and the knock-down grain named apart in the schema and in every read.
- **Database** — captures already loaded predate any of this. A wipe history read now is a snapshot
  of the present; whether past wipes can be attributed to past captures depends on whether the
  history carries timestamps.
- **Front-end** — wipes on the capture report and the captures list. A run with a wipe in it is a run
  whose gold rate needs reading differently.

## Technical References:

- `packages/api/src/domain/entity/combat-event.entity.ts:31` — "`taken` has no `amount`", which is
  what makes `hp` the damage-to-HP-pool reading rather than health remaining; `fatal` marks a foe
  dying.
- `packages/api/src/application/write/capture-frame.mapper.ts:341-362` — `hp`/`mana` pass straight
  through from the frame.
- `packages/api/src/application/write/capture-frame.mapper.ts:233` — the v1.3.0 `fxDrop` denylist
  that removes the `death` fx subtype.
- `tools/socket-capture/baiak-socket-capture.user.js:98` — the `fxDrop` list, and the note that
  `death` is a monster dying.
- `tools/socket-capture/baiak-socket-capture.user.js:218` — `stats.byFx`, every subtype counted
  before the denylist applies. The cheapest possible probe here.
- `packages/api/src/infrastructure/adapter/baiak-game.http.adapter.ts:80` — the tRPC call shape a
  wipe-history read would follow.
- `packages/api/src/application/port/baiak-game.port.ts` — the port a second game read extends.
- `packages/api/src/domain/value-object/combat-event-kind.enum.ts` — the five kinds, which are the
  game's own `k` values; none of them is a death.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — `k_gift_of_life` and `d_gift` both declare
  `special_gift_of_life: 1`, described as surviving a lethal hit by healing 40% HP on a 60s cooldown.
- `docs/roadmap/38-capture-data-collection-gaps.md` — the two remaining collection gaps the death
  signal was split away from.
- `docs/roadmap/32-controlled-respec-ab-runs.md` — shipped without valuing `special_gift_of_life`;
  this item is what makes that weight reachable.

## Open questions:

- **Does the game emit anything at all when a party member drops?** Read `stats.byFx` during a run
  that deliberately wipes. Everything else waits on the answer, and it costs one recording session.
  If the answer is no, the per-character grain is unreachable and `special_gift_of_life` is
  permanently unweightable — which is itself worth knowing and recording.
- **Where is the wipe history, and what does it carry?** Timestamps, gold lost, hunt, per-character
  or per-party. Probably a `/baiak-wiki-scrape` session reading the live game rather than any code.
- **Does a wipe appear in the capture stream at all?** If the party dying produces a distinguishable
  frame, the capture can record it directly and the history is only a cross-check. If it does not,
  wipes can only ever be matched to captures by time, and a short run may not be attributable.
- **Is the knight's `hp` minimum of 1 a clamp, or did it genuinely never drop?** 21,534 events with
  no zero is either the game flooring its own report or a very well-healed tank. It decides whether
  the HP pool is usable as a survivability signal at all.
- **Knock-down or wipe — one grain or two?** If the game only ever reports wipes, the two grains
  collapse and this item gets simpler. If it reports both, both get built, named apart.
- **Is gold loss recoverable historically?** If the wipe history is a rolling window rather than a
  full log, the cost of past wipes is already gone and only future runs can be measured.
