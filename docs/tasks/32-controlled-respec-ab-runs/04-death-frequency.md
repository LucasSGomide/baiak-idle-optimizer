# 04 — Death frequency

**Roadmap:** [32](../../roadmap/32-controlled-respec-ab-runs.md) · **Scope:** back-end · **Depends on:** 01, **39**

> ## ⛔ Blocked — the premise below is disproven
>
> This task rests on "a death is a `taken` event reaching `hp = 0`", and flags confirming that
> reading as part of the work. **It was confirmed false on 2026-08-02**, across 62,890 combat events:
>
> | vocation | `taken` | `hp = 0` | `hp = 0` **and** `mana > 0` |
> |---|---|---|---|
> | druid | 1,555 | 1,487 | **1,487** |
> | knight | 21,534 | 0 | 0 |
> | paladin | 1,396 | 15 | **15** |
>
> On a `taken` event `amount` is always null and `hp` is **the damage that landed on the HP pool**,
> not remaining HP — `combat-event.entity.ts:31` says so outright. Every `hp = 0` row has
> `mana > 0`: a mana shield eating the hit, the opposite of dying. The druid is not dropping 1,487
> times, and the knight — the tank — has **zero** such rows in 21,534 events, min 1.
>
> `fatal` is `false` on every row, no table carries a death column, and the `fx` `death` subtype is a
> *monster* dying (`baiak-socket-capture.user.js:98`). **No party death is recorded anywhere.**
>
> [Roadmap 39](../../roadmap/39-collect-death-measurement.md) owns getting the signal collected.
> Nothing here is implementable until it lands, and the acceptance criteria below must be rewritten
> against whatever it turns out the game actually emits — not merely re-pointed at a new column.

## Context
- `special_gift_of_life` survives one lethal hit per 60 seconds. Its worth is not a damage figure
  and no respec pair measures it — it is entirely a function of how often you would otherwise die.
- That is already in the data. Deaths need no new run, which makes this the one part of roadmap 32
  that ships without waiting on doc 34 or on any in-game experiment.
- The signal is inferred, not declared, and that is the catch. `combat_event.fatal` is **never
  set** — zero rows across captures 5 and 6. What does appear is `taken` events with `hp = 0`: 80 of
  them across those two captures. Confirming that reading is part of this task, not an assumption
  it may rest on.
- Rates split by character and vocation, because a level-140 knight and a level-261 paladin in the
  same party do not die at the same rate and averaging them answers nobody's question.
- **The word "death" in this task is wrong, the measure is not.** In the game a *death* is a party
  **wipe**, which costs gold and has its own per-character history; a character reaching 0 HP is a
  knock-down. This task values `special_gift_of_life`, which prevents exactly the knock-down, so the
  `hp = 0` grain is the right one — but read "death" here as "zero-HP event" throughout, and rename
  it before implementing. [Roadmap 35](../../roadmap/35-party-wipes-and-death-history.md) owns wipes
  and is where that naming gets settled.

## Technical details
- **Back-end** — a read over captures producing deaths per hour, grouped by character, vocation and
  hunt, over task 01's homogeneous segment so the denominator matches every other rate in the item.
- **Back-end** — a death is a `taken` event reaching `hp = 0`. Consecutive zero-HP events inside one
  60-second window count once: the value being estimated is how often the node's cooldown would
  actually fire, so a second death while it is down is not a second save.
- **Back-end** — report the raw zero-HP event count alongside the deduplicated death count. If they
  diverge wildly the `hp = 0` reading is wrong, and the numbers are how that gets caught.
- **Back-end** — report `fatal` counts too, even though they are expected to be zero. The day the
  game starts setting it, this read is what notices.
- **Back-end** — a hunt with no recorded death reports zero deaths, not "no data" — an absent death
  is a real observation here, unlike an absent damage event in task 01.
- **Back-end** — read-only, bespoke shape, so a DAO (non-negotiable 7).
- **Back-end** — no gear or talent attribution. Whether the character *had* Gift of Life is roadmap
  33's problem; this task measures the hazard rate only.

## Acceptance criteria
- [ ] `(integration)` a `taken` event with `hp = 0` counts as a death; one with `hp > 0` does not
- [ ] `(unit)` two zero-HP events 30 seconds apart count as one death; two 90 seconds apart count as
      two
- [ ] `(unit)` the result reports the raw zero-HP event count separately from the deduplicated death
      count
- [ ] `(unit)` the result reports the `fatal`-flagged count separately from both
- [ ] `(integration)` deaths per hour uses the homogeneous segment duration, not the capture's
      wall-clock duration
- [ ] `(integration)` rates are grouped by character, vocation and hunt
- [ ] `(integration)` a hunt with no zero-HP event reports a zero rate rather than raising

## References
- `packages/api/src/domain/entity/combat-event.entity.ts` — `hp` is populated on `taken` only and is
  the acting character's, never the foe's; `fatal` and `killed` are separate booleans.
- Observed 2026-07-31 over captures 5 and 6: 1,783 `taken` events, 80 with `hp = 0`, 0 with `fatal`
  set, out of 9,205 combat events.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — `k_gift_of_life` and `d_gift` both declare
  `special_gift_of_life: 1`, described as surviving a lethal hit by healing 40% HP on a 60s cooldown.
- `docs/roadmap/05-combat-analytics.md` — the existing per-capture aggregation.
- `docs/architecture-api.md`, Read path — DAO versus repository.

## Implement with
`/api-feature`
