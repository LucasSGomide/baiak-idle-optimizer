# 39 — Collect death measurement

**Depends on:** 19 · **Status:** not-started · **Estimate:** 4

> **Not yet refined.** Split out of [38](38-capture-data-collection-gaps.md) on 2026-08-02, which
> asked in its own open questions whether it was one item or three. This is the one that needs a
> **recording change**; 38 keeps the two that may be answerable from frames already arriving.
> Run `/roadmap-plan-item` before `/roadmap-task-breakdown`.

## Context

- **Nothing in the capture data records a character going down.** Not a flag, not a column, not a
  frame. That was discovered by disproving the assumption
  [32 task 04](../tasks/32-controlled-respec-ab-runs/04-death-frequency.md) was written on, and it
  blocks that task outright.
- The value at stake is `special_gift_of_life`, which survives one lethal hit per 60 seconds. Its
  worth is not a damage figure — it is entirely a function of how often you would otherwise go down,
  so no respec A/B run can measure it. Only a hazard rate can.

### What was assumed, and what is true

Task 04 assumed a `taken` event reaching `hp = 0` was a knock-down. **Measured 2026-08-02 across
62,890 combat events, it is the opposite.**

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

- `combat_event.fatal` is `false` on all 62,890 rows.
- No `death`, `wipe` or equivalent column on `capture_stat` or `wave_stat`, and no table holds one.
- The `fx` `death` subtype is not it either. The userscript's `fxDrop` denylist
  (`baiak-socket-capture.user.js:98`) already records that it "exactly equals combatlog's `killed`
  count, and carries only x/y" — it is a **monster** dying, and dropping it is correct.

### Who is waiting on it

- [32 task 04](../tasks/32-controlled-respec-ab-runs/04-death-frequency.md) — blocked outright.
- [35](35-party-wipes-and-death-history.md) — its per-character half. 35 owns the *wipe* grain and
  the game's own wipe history; this item owns the per-character knock-down, and 35's naming question
  ("death" means two different things) has to be settled before either writes a column.

## Technical Details:

- **Userscript** — start by finding out what the game emits that we discard. `fxDrop` is a denylist
  by design and `stats.byFx` counts every subtype **before** dropping it
  (`baiak-socket-capture.user.js:218`), so a recording session where the party deliberately wipes
  answers the whole question with **no code change at all**. Do that before proposing anything.
- **Userscript** — read-only, as always. This is answered by keeping more of what arrives, never by
  sending a message to the game.
- **Back-end** — whatever gets added must survive the existing pipeline unchanged: an unrecognised
  frame subtype is skipped, never a load failure. `parseCombatlog` already returns `[]` on an unknown
  `k` and that property must be kept.
- **Back-end** — versioning. `userscriptVersion` infers a capture's generation from which fx subtypes
  appear; anything added here extends that inference rather than replacing it, or every capture
  recorded before this item becomes unreadable.
- **Back-end** — once the signal exists, the read is a hazard rate: knock-downs per hour by
  character, vocation and hunt, over task 01's homogeneous segment so the denominator matches every
  other rate in the item. Consecutive events inside one 60-second window count once — the value being
  estimated is how often the node's cooldown would actually fire.
- **Database** — no schema until the collection question is answered, and no column called `death`
  alone. See 35.

## Technical References:

- `packages/api/src/domain/entity/combat-event.entity.ts:31` — "`taken` has no `amount`", which is
  what makes `hp` the damage-to-HP-pool reading rather than health remaining.
- `packages/api/src/application/write/capture-frame.mapper.ts:341-362` — `hp`/`mana` pass straight
  through from the frame.
- `tools/socket-capture/baiak-socket-capture.user.js:98` — the `fxDrop` list, and the note that
  `death` is a monster dying.
- `tools/socket-capture/baiak-socket-capture.user.js:218` — `stats.byFx`, every subtype counted
  before the denylist applies. The cheapest possible probe here.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — `k_gift_of_life` and `d_gift` both declare
  `special_gift_of_life: 1`, described as surviving a lethal hit by healing 40% HP on a 60s cooldown.
- `docs/roadmap/35-party-wipes-and-death-history.md` — owns wipes, gold lost and the naming.
- `docs/roadmap/38-capture-data-collection-gaps.md` — the two remaining collection gaps this split
  away from.

## Open questions:

- **Does the game emit anything at all when a party member drops?** Read `stats.byFx` during a run
  that deliberately wipes. Everything else waits on the answer, and it costs one recording session.
  If the answer is no, this item becomes "there is no signal" and `special_gift_of_life` is
  permanently unweightable — which is itself worth knowing and recording.
- **Is the knight's `hp` minimum of 1 a clamp, or did it genuinely never drop?** 21,534 events with
  no zero is either the game flooring its own report or a very well-healed tank. It decides whether
  the HP pool is usable as a survivability signal at all.
- **Knock-down or wipe?** 35 states the game's own model is a party *wipe*, with per-character
  history and a gold cost. `special_gift_of_life` prevents the knock-down, so this item needs that
  grain — but if the game only ever reports wipes, the two items merge.
