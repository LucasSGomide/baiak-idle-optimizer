# 35 — Party wipes and death history

**Depends on:** 04 · **Status:** not-started · **Estimate:** 4

> **Not yet refined.** Written while breaking down 34, from one observation and one operator
> correction. Run `/roadmap-plan-item` on this before `/roadmap-task-breakdown`.

## Context
- Dying costs money and nothing in this repo records it. A run that wiped is a run whose gold and xp
  rates are wrong, and no listing, report or comparison says so.
- **A death is a party wipe, not a character dropping.** The game records a per-character history of
  these, called a *wipe*, and losing gold is attached to it. This is the operator's account of the
  game's own model and it is the single most important thing about this item: it means the obvious
  signal in the capture data is measuring something else.
- The capture data has a *per-character* signal, not a wipe signal: `taken` events whose `hp` reaches
  0, 80 of them across captures 5 and 6. Under the wipe model those are individual knock-downs, and
  80 knock-downs across two ten-minute runs might be a handful of wipes or none at all.
- **Two grains, both real, and they answer different questions.** A character reaching 0 HP is what
  `special_gift_of_life` prevents, so it is the right grain for
  [32 task 04](../tasks/32-controlled-respec-ab-runs/04-death-frequency.md), which values that node.
  A wipe is what costs gold and ends a run, so it is the right grain for "is this build safe for
  this hunt". Collapsing them into one number answers neither.
- `combat_event.fatal` is not the wipe flag — it marks a **foe** dying, and it is set on zero rows
  across captures 5 and 6 anyway. The `fx` `death` subtype is an animation the userscript's v1.3.0
  `fxDrop` denylist removes before the frame is written.

> **Blocked by [39](39-collect-death-measurement.md).** Measured 2026-08-02: the `hp = 0` signal
> this item's context leans on is **not** a knock-down — it is a mana shield absorbing a hit, and
> every one of the 1,502 such events also carries `mana > 0`. No party death is recorded anywhere.
> Item 39 owns collecting the signal; this item still owns wipes, gold lost and the naming.

## Technical Details:
- **Back-end** — find the game's wipe history first. `characters.list` is a tRPC read
  (`baiak-game.http.adapter.ts:80`); the wipe history is presumably a sibling procedure, and reading
  it is one more query on the same client. Everything else in this item depends on what it returns.
- **Back-end** — the history is authoritative and needs no inference, but it is *character* state,
  not capture state: it says wipes happened, not that they happened during a given recording. Tying
  a wipe to a capture means matching on time, the same way `character_snapshot` already brackets.
- **Back-end** — record the per-character zero-HP count too, as its own measure, and keep the two
  named apart in the schema and in every read. `death` is now an ambiguous word in this domain and
  should probably not appear alone in a column name.
- **Back-end** — gold lost per wipe, if the history carries it. That is the number that makes a wipe
  cost something comparable to a damage rate.
- **Back-end** — grouped by character, vocation and hunt. A level-140 knight and a level-261 paladin
  do not wipe at the same rate and averaging them answers nobody.
- **Database** — captures already loaded predate any of this. A wipe history read now is a snapshot
  of the present; whether past wipes can be attributed to past captures depends on whether the
  history carries timestamps.
- **Front-end** — wipes on the capture report and the captures list. A run with a wipe in it is a run
  whose gold rate needs reading differently.
- **Userscript** — read-only, as always. The wipe history is a query, never a message to the game
  (this repo never calls `room.send`).

## Technical References:
- `packages/api/src/infrastructure/adapter/baiak-game.http.adapter.ts:80` — the tRPC call shape a
  wipe-history read would follow.
- `packages/api/src/application/port/baiak-game.port.ts` — the port a second game read extends.
- `packages/api/src/domain/value-object/combat-event-kind.enum.ts` — the five kinds, which are the
  game's own `k` values; none of them is a death.
- `packages/api/src/domain/entity/combat-event.entity.ts` — `hp` is populated on `taken` only and is
  the acting character's, never the foe's; `fatal` marks a foe dying.
- `packages/api/src/application/write/capture-frame.mapper.ts:233` — the v1.3.0 `fxDrop` denylist
  that removes the `death` fx subtype.
- `docs/tasks/32-controlled-respec-ab-runs/04-death-frequency.md` — the per-character read this item
  must serve rather than duplicate, and whose framing needs correcting once the wipe model is
  confirmed.
- Observed 2026-07-31 over captures 5 and 6: 1,783 `taken` events, 80 with `hp = 0`, 0 with `fatal`
  set, out of 9,205 combat events.

## Open questions:
- **Where is the wipe history, and what does it carry?** Timestamps, gold lost, hunt, per-character
  or per-party. Every other decision here waits on the answer, so this is the first thing to do —
  probably a `/baiak-wiki-scrape` session reading the live game rather than any code.
- **Does a wipe appear in the capture stream at all?** If the party dying produces a distinguishable
  frame, the capture can record it directly and the history is only a cross-check. If it does not,
  wipes can only ever be matched to captures by time, and a short run may not be attributable.
- **Is `hp = 0` really a knock-down?** 80 across two ten-minute runs is roughly one every 15 seconds
  of hunting. That is plausible for a party absorbing hits with a healer, and implausible for
  anything more serious — worth confirming against the game before either grain is built on.
- **Does 32 task 04 need rewriting?** It calls the `hp = 0` count a death and its rate "deaths per
  hour". Under the wipe model that name is wrong even though the measure is right for what it is
  valuing. Renaming it is cheap now and expensive after it ships.
- **Is gold loss recoverable historically?** If the wipe history is a rolling window rather than a
  full log, the cost of past wipes is already gone and only future runs can be measured.
