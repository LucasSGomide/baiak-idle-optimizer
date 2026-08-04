# 01 — Sound alert when the Loot Pouch nears full / before auto-sell fires

**Depends on:** 02 · **Verdict:** viable, verified · **Estimate:** 5

**Verdict: viable, verified 2026-07-26.** Every input was confirmed against a live session. No frame
is sent to the game.

## Context
- Baiak Idle is an idle game, but the Loot Pouch is not idle. It fills, and once full the server
  drops new loot on the floor. The free auto-sell has a 10-minute cooldown; shortening it is a store
  purchase. The result is a game you have to keep watching, which defeats the point.
- The fix that does not touch the rules is a **sound on this machine** when the pouch is about to
  matter — either nearing full, or about to be emptied by auto-sell.
- This does not make the game more automated. It makes it *interruptible*: you stop watching, and
  the machine tells you when two minutes of clicking is worth doing.

## Technical Details
- **Trigger, not a poll.** `state.shared.autoSellCdUntil` is an **absolute epoch-ms timestamp of the
  next auto-sell**, handed down by the server. Read it, sleep until shortly before it, fetch once,
  evaluate, sleep again. One authenticated request per auto-sell cycle, self-scheduling off the
  server's own clock. `manualSellCdUntil` is the same for the manual sell button.
- **Occupancy** — `inventory` is `{name: count}` for stackables only and **is not the pouch count**.
  Observed live: `inventory` had 3 entries while the pouch UI read 38/38. Slot occupancy must come
  from the DOM cell count (doc 02) or from `invSlots` minus free cells. *This is the one number the
  design still needs a source for — see Blockers.*
- **Two alert conditions**, both off a single switch each:
  1. `occupancy >= autoSellPct` (live value: 95) and `autoSellFull` is on → auto-sell is imminent.
  2. `occupancy == invSlots` → pouch full, loot is being dropped right now.
- **Alert channel** — desktop sound only. No push, no external service, no secret to manage.
- **On/off switch** — required, per-alert, in a local config file. Not a compile-time constant.
- **Where it runs** — extends `tools/socket-capture/`, which already owns the local sink process and
  an observe-only Tampermonkey userscript. Nothing new is scaffolded.
- **Token** — `$BAIAK_TOKEN` from the environment, same contract as `make character-snapshot`. Never
  written to a repo file.

### Technical References
- `state.shared` on `characters.list`: `autoSellFull`, `autoSellPct`, `autoSellCdUntil`,
  `manualSellCdUntil`, `invSlots`, `inventory`, `protectTiers`, `noSellItems`, `lootSkip`, `rev`.
- Live values observed 2026-07-26: `autoSellFull=true`, `autoSellPct=95`, `invSlots=38`,
  `protectUnlocked=false`, `protectTiers=[]`, `noSellItems=[]`, `lootSkip=`73 entries.
- The server also pushes a full-pouch message as translatable text with params —
  `"Loot Pouch cheia ({s}/{s})! Loot novo está ficando pra trás…"` — in the same `{kind, text,
  params}` shape as the `wave` notifies already recorded in `tools/socket-capture/captures/`. It
  carries current/max slots. **Not yet observed in a capture** because no capture has run with a
  full pouch; the existing 15-minute captures contain only `kind: "wave"`.
- A party variant exists: `"{name}'s Loot Pouch is full ({s}/{s})!"` — it fires per character.
- `tools/socket-capture/internals.md` — sharded socket path, msgpack framing, why the hook installs
  at `document-start`.

## Blockers
- **Pick the occupancy source.** The socket full-notify (free, but fires only at 100%, and the frame
  kind is unconfirmed) vs. the DOM cell count (gives a live percentage, but requires doc 02's
  userscript). One capture with a full pouch resolves the first half.
- Nothing else. The auto-sell timer, the thresholds and the token path are all confirmed.

## What this does not solve
An alert cannot save an item if you are genuinely away — auto-sell fires on the server's schedule
whether or not the sound played. The only in-rules standing protection is `noSellItems`, which is
name-keyed and set by hand in the UI. See doc 02 for what to put in it.
