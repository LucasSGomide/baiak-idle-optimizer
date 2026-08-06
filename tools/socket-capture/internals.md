# Internals — how the capture works

Developer reference. For running a capture, see [`README.md`](./README.md).

Verified against the game bundle `index-Bso2MvjM.js` (2.8 MB), 2026-07-24. Bundle hashes change on
deploy — re-derive rather than trusting this if frames stop decoding.

## Wire format

Base endpoint `wss://baiakidle.com/rt`, built as `${protocol==='https:'?'wss':'ws'}://${location.host}/rt`.
(The `ws://127.0.0.1:2567` in the bundle is the Colyseus dev default, not live.)

⚠️ **The actual socket URL is neither that base nor derivable from the bundle.** Two surprises,
both observed live (2026-07-25):

```
wss://baiakidle.com/rt2-9/QWKbr3s5o/TmYIR3JQA?sessionId=hJ6TjYgb_
wss://baiakidle.com/rt3-6/FkYtijhBm/cWFANCPzp?sessionId=X2GSLG1W6
                    ^shard  ^processId ^roomId
```

1. Colyseus `buildEndpoint` appends `/<processId>/<roomId>?sessionId=…`, so nothing ever ends at `/rt`.
2. **The path is sharded.** Matchmaking returns a `publicAddress` per room (`/rt2-9`, `/rt3-6`, …)
   and `buildEndpoint` prefers it over `settings.pathname`. The static `/rt` in the bundle is only
   the fallback — grepping the bundle cannot tell you the live path.

Three concurrent sockets are normal (chat, city/hunt, party), and they can land on different shards.

The filter is therefore `^wss?://[^/]+/rt[^/?]*(/|\?|$)` — any first path segment starting with
`rt`. Sockets that fail it are counted in `stats.ignoredSockets` with their URLs in
`stats.ignoredUrls`; that diagnostic is what identified the shards, keep it. `selftest.mjs` asserts
against the real URLs above.

Version history of this bug: 1.0.0 matched `/\/rt(\?|$)/` (attached to nothing), 1.1.0 matched
`/\/rt(\/|\?|$)/` (still nothing — the shard suffix), 1.2.0 works.

Every frame is binary, `binaryType = 'arraybuffer'`:

```
byte 0 = colyseus Protocol
  9 HANDSHAKE · 10 JOIN_ROOM · 11 ERROR · 12 LEAVE_ROOM · 13 ROOM_DATA
  14 ROOM_STATE · 15 ROOM_STATE_PATCH · 16 ROOM_DATA_SCHEMA · 17 ROOM_DATA_BYTES

ROOM_DATA (13): [13][msgpack str|int message type][msgpack payload]
```

**The payload is plain msgpack.** Colyseus decodes it with msgpackr's *standalone* `unpack`, which
is built with `useRecords: false`, so no msgpackr record extensions ever appear on the wire — that
is why the userscript ships its own ~100-line decoder and needs no `@require`. This was the main
open question before building; it is settled.

Protocols 14/15 are `@colyseus/schema` state patches: high-volume, binary, and undecodable without
the room schema. They are counted in `stats.byProtocol` and deliberately not stored.

## Why `document-start`, and why wrap the constructor

Colyseus captures `globalThis.WebSocket` when its transport module first evaluates, and the `Room`
instance is module-scoped — there is no way to reach it from the page afterwards. So the hook has to
be installed before the game bundle runs.

Wrapping the *constructor* rather than one instance means reconnects and room switches
(`hunt` → `city` → `partyhunt`) are picked up automatically. `Reflect.construct` is used so that
colyseus's own `try { new WebSocket(url, {headers, protocols}) } catch { … }` fallback still behaves
as it expects.

Note: `read_network_requests` (and the DevTools Network panel's HTTP view) is HTTP-only and never
surfaces WebSocket frames. Injecting via `javascript_tool` also cannot work — it runs too late and
dies on reload.

## `combatlog` entry schema

The server pushes `onMessage("combatlog", entries[])` — an array of per-hit events. This is the
highest-fidelity build data available anywhere in the game: the `Server Log` chat line is a lossy,
locale-formatted rendering of exactly these objects.

**Five `k` values, and that is the complete set** — verified against the bundle's formatter (`m4`) and
observed live 2026-07-25. An earlier version of this table listed only three and cost a re-run.

| `k` | Fields | Meaning |
|---|---|---|
| `dealt` | `voc` `amount` `el` `foe` `crit` `fatal` `killed` | You hit something |
| `taken` | `voc` `el` `foe` `hp` `mana` **`crit`** | Something hit you |
| `healSelf` | `voc` `amount` | Self-heal |
| `healOther` | `voc` `amount` **`target`** | Healing a party member — `target` is their **character name**, not a vocation |
| `potion` | `voc` `amount` **`mana`** (bool) | Potion used; `mana:true` = mana potion, else health |

| Field | Type | Meaning |
|---|---|---|
| `voc` | vocation key | Which of your characters |
| `amount` | number | Damage / healing / restored |
| `el` | `physical` \| `energy` \| `earth` \| `fire` \| `ice` \| `holy` \| `death` | Damage element |
| `foe` | `{kind:"mob", name}` or `{kind, voc, name}` | Target / attacker |
| `crit` | bool | Critical hit — **present on `taken` too**: mobs crit you |
| `fatal` | bool | **Onslaught proc**. Only fires if an Onslaught rarity attribute is rolled — with none on the gear it is `false` on every hit, which is a fact about the gear, not a capture failure |
| `killed` | bool | This hit killed the target |
| `hp` | number | Life lost (`k:"taken"`) |
| `mana` | number | Absorbed by Magic Shield before HP (`k:"taken"`) — but a **bool** on `k:"potion"` |

Rooms that push `combatlog`: the main hunt/party room, plus `warzone` and `arena`.

## `fx` — misleadingly named, and half of it is build data

`fx` is ~94% of stored frames, which makes it look like a firehose to discard. It is actually a
**multiplexed channel**, keyed on `payload.t`, and four of its subtypes carry numbers that exist
nowhere else on the wire. Counts below are from the 2026-07-25 15-minute Glooth Bandit capture.

| `t` | Count | Fields | Verdict |
|---|---:|---|---|
| `effect` | 115,570 | `effectId` `x` `y` | **dropped** — sprite id only |
| `hit` | 21,721 | `targetId` `amount` `crit` `element` | **dropped** — subsumed by `combatlog` (below) |
| `heal` | 11,263 | `targetId` `kind`(`hp`/`mana`) `amount` | **kept** — the only mana-sustain source |
| `projectile` | 9,587 | `missileId` `fromX/Y` `toX/Y` | **dropped** — no amount attached |
| `say` | 8,227 | `text` `color` `x` `y` | **kept** — buffs and skill advances |
| `cd` | 5,644 | `words` `group` `cd` `gcd` `slot` | **kept** — the rotation |
| `atk` | 5,062 | `memberId` `cd` | **kept** — measured attack speed |
| `xp` | 4,248 | `amount` | **kept** — xp/h |
| `death` | 2,124 | `x` `y` | **dropped** — exactly equals `combatlog`'s `killed` count |
| `gold` | 2,124 | `amount` | **kept** — gold/h |
| `levelup` | 5 | `memberId` | **kept** |

Dropping those four cuts ~80% of stored frames and loses nothing.

**Why `hit` is redundant, checked rather than assumed.** Its element histogram matched
`combatlog`'s `dealt` exactly on every element *except* physical, where it had 2,587 extra. Those
extras are all `targetId: 0` — damage *taken*. So `hit` = dealt ∪ taken, but strictly poorer: it has
no `foe`, `voc`, `fatal` or `killed`, and its taken half is a **subset** (2,587 vs `combatlog`'s
3,233) because a hit fully absorbed by Magic Shield renders no number. Non-zero `targetId` values are
mob ids.

**`cd.slot` == `atk.memberId` == `heal.targetId` — the party-member index.** Established by joining
the two streams on healing: slot 1's 576 `exura sio` casts matched `combatlog` `healOther` exactly,
and slot 0's 18 `exura gran san` matched `healSelf`. The loader's roster resolution uses precisely that correspondence
to name members with a `voc`, and leaves them as `member N` when the match is ambiguous.

Two more traps:

1. **`say` duplicates `cd` for every spell** — same word, same count. What's left after subtracting
   the `cd` words is the payload: buffs like `utamo vita` (100 casts) emit **no `cd` frame at all**,
   plus skill advances (`Magic 88!`) and the potion `Aaaaah...` that `combatlog` already covers.
   A targeted cast is said as `exura sio "Finório"` but cd-framed as bare `exura sio`.
2. **`fxDrop` is a denylist, not an allowlist.** A new data-bearing subtype must survive by default;
   `stats.byFx` counts every subtype seen *before* the drop, so it's the place to look first.

`fx` also finally answers the spell-attribution problem this file notes above: `combatlog` gives only
an element, so `exori con` and `exori gran con` are indistinguishable there. `cd.words` separates
them.

## Storage format

A recording window is one JSON object per line (NDJSON), built up under
`packages/api/temp/captures/<window-uuid>.ndjson` and content-addressed by its sha256 when the
window closes:

```json
{"kind":"msg","type":"combatlog","socket":1,"seq":42,"t":1769...,"payload":[ … ]}
{"kind":"meta","event":"ws-open","socket":1,"url":"wss://baiakidle.com/rt","seq":0,"t":1769...}
{"kind":"protocol","socket":1,"code":10,"bytes":57,"seq":1,"t":1769...}
```

`LoadCaptureUseCase` reads `kind:"msg"` with `type:"combatlog"` (damage) and `type:"fx"` (rotation, attack
speed, sustain, yield); everything else is counted so you can see what else the socket carries (loot,
forge results, boss state).

## Tuning

Constants at the top of the userscript:

| Key | Default | Notes |
|---|---|---|
| `api` | `http://127.0.0.1:3000` | Where the tibia-idle API is listening |
| `pollMs` | 1000 ms | How often the widget asks the API what the window is doing |
| `defaultMinutes` | 10 | The window length the panel offers, matching the API's own default |
| `flushMs` / `flushAt` | 2000 ms / 200 events | How eagerly batches are posted |
| `maxBuffer` | 50000 | Events held in the page while the API is unreachable |
| `ringSize` | 5000 | Kept for `__baiakCapture.tail()` |
| `skipTypes` | `['chat']` | Whole message types to drop. `chat` is global player chatter — `geral`/`help`/`market` only, no combat data |
| `fxDrop` | `['effect','projectile','hit','death']` | `fx` subtypes to drop — see the `fx` section above. Denylist on purpose |
| `verbose` | `false` | Log every decoded message type to the console |

## What the report answers

Damage by actor and share of party damage · damage by element per actor (the auto-attack vs spell
split — the game derives a spell's element from its words, so `exori con` / `exori gran con` are
**physical** and only the `san` spells are holy) · measured crit rate and `fatal`/Onslaught proc
rate · healing and potion burn per actor · damage taken by element (which `Protect` to imbue) ·
whether `crit` ever appears on a spell line · and whether an earth hit lands on a glooth mob for
nonzero damage (the `docs/knowledge-base/wiki/10` immunity conflict — **closed as `OVERRIDE`** by the 2026-07-25 capture).

From `fx`: casts per spell per character with cooldown uptime (`casts × cd ÷ window` — a big
cooldown sitting well under 100% is idling) · measured auto-attack interval vs the 2000 ms base ·
mana and HP actually restored per character · xp/h and gold/h · level-ups and skill advances. The
before/after `--diff` covers attack interval, per-spell casts/min and yield too, since a respec
usually shows up there before it shows up in dps.

Reports worth keeping go in [`docs/knowledge-base/`](../../docs/knowledge-base/), which is the source
of truth for every measured number quoted elsewhere in this repo.

## Safety rules

- Observe only. Never `room.send`, never inject a frame. `selftest.mjs` asserts this by throwing if
  the script ever calls `send`.
- Never replay authenticated tRPC calls — the `localStorage` token authorises market, auction, coin
  and guild mutations, and `auction.bid` needs no password and no captcha.
- Installing or updating the userscript needs a page reload, which interrupts an active hunt.
