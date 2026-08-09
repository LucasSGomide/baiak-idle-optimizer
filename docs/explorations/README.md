# Explorations

Ideas that have been researched but **not** committed to. Nothing here is scheduled, nothing here
blocks `docs/roadmap/`, and the roadmap numbering is untouched by anything in this folder.

Each doc carries a **Verdict** — viable, blocked, or ruled out — so a later reader knows whether the
research still needs redoing. Numbers are permanent IDs on their own sequence, never renumbered.
`R11` in a `Depends on` field means roadmap doc 11. The table is generated from the docs' metadata
headers by `make roadmap-sync`, sorted by estimate desc — edit the doc, not the table. Add items
with `/roadmap-plan-item`.

| # | Idea | Est | Depends on | Verdict |
|---|---|---|---|---|
| [06](06-retire-the-markdown-folders.md) | Retire the markdown knowledge-base folders into the app | 8 | R08, R10, R20 | viable, not yet spiked |
| [08](08-combat-action-model.md) | The combat action model: what one action does, and what modifies it | 7 | 07 | closed — ability id found on the wire, ingest built by [R52](../roadmap/52-attribute-combat-events-by-missile-id.md) |
| [05](05-deployed-capture-ingestion.md) | Capture ingestion when the API is not on your machine | 5 | R20 | viable, not yet spiked |
| [07](07-damage-formula.md) | The damage formula | 5 | R10, R08 | partly solved — resistance proven exactly, base roll blocked on data |
| [09](09-forcing-the-game-to-persist-state.md) | Getting a fresh snapshot without reloading the tab by hand | 4 | — | viable, not yet spiked |
| [03](03-loot-tier-list.md) | Per-hunt ranking of what to skip, keep and sell | 3 | R11 | viable, not yet spiked |

## The rule boundary — read this before building any of it

Baiak Idle's own rules ship inside the client bundle, in the pt→en i18n map:

> "Bots externos, macros, scripts ou qualquer automacao de terceiros sao proibidos. O helper e as
> automacoes oficiais do Baiak Idle (combate, rotacao, coleta etc.) sao permitidas."
>
> — *"External bots, macros, scripts or any third-party automation are prohibited. The official
> Baiak Idle helper and built-in automations (combat, rotation, loot, etc.) are allowed."*

Enforcement is real: the client has a `BANIDO` connection state, and the staff view shows `lastIp`
**and `lastFp`** (device fingerprint) per account. IP is not the only axis being watched.

**The line this folder does not cross: no frame is ever sent to the game.** Reading the tRPC API,
listening to the WebSocket, and reading the DOM the client already rendered on your own screen are
all indistinguishable from you looking at your own screen. Originating a message is not.

Concretely, everything in this folder is **read-only**, and these stay off the table:

| Tempting | Frame | Why not |
|---|---|---|
| Auto-move keepers to the backpack | `bagmove {hash, to}` | third-party automation |
| Auto-sell on your behalf | `sellall {protected}` | same — and pointless, see below |
| Sync the keep list from a computed policy | `nosellitems {names}` | same; set it by hand in the UI |
| Sync the skip list | `lootskip {names}` | same |

**Automating the sell click buys less than it looks like it does.** The server enforces two separate
cooldowns, `sellCd.auto` and `sellCd.manual`, and hands both to the client. A script clicking sell
hits exactly the same wall your finger does. What automation would buy is *not having to be present*
— which is precisely what an alert buys you legitimately.

## Why the loot docs are parked

Doc 03 is the last of the loot ideas. The real gap it addresses — knowing *which* items are worth
keeping — is the same modelling problem `docs/roadmap/08-gear-planner.md` and
`14-attribute-effectiveness.md` already own. Any attribute weighting invented here would be a second,
weaker copy of that model. Revisit once the foundation exists and there is a real attribute model to
point at.

The two live-alerting siblings are gone: [ditched 01](../ditched/01-loot-pouch-alerts.md) (pouch-full
sound) and [ditched 02](../ditched/02-keeper-item-rules.md) (keeper-attribute alert). Both were
verified viable and ditched anyway — an alert only pays off while you are at the machine, and
`noSellItems` already covers being away. Their research is the *Verified reference* section below.

## Verified reference (2026-07-26)

Against bundle `index-CPMHld2M.js` and a live authenticated session.

- **114 distinct client→server Colyseus message names** are extractable from the bundle with their
  payload shapes, via `grep -oE '\.send\("[a-zA-Z0-9_:.-]+"'`. Outgoing frames encode as the mirror
  of the incoming format documented in `tools/socket-capture/internals.md`:
  `[13][msgpack string type][msgpack payload]`. Recorded as fact, not as a plan.
- **The loot pouch is split across two sources**, and this is the single most important finding:

  | Source | Contains | Missing |
  |---|---|---|
  | tRPC `characters.list` → `state.shared.inventory` | stackables only, as `{name: count}` | every rolled gear item |
  | Pouch grid DOM, `data-cmpitem` per cell | `{name, tier, upLevel, attrs:[{id,level}], uid, hash}` | nothing needed |

  Observed live: 38/38 cells = 35 rolled gear items + 3 stackable cells, while `inventory` listed
  exactly those 3 stackables. **Rolled attributes of pouch items are not in the tRPC API at all.**
- `state.shared` fields that matter here: `inventory`, `invSlots`, `backpackInv`, `backpackSlots`,
  `autoSellFull`, `autoSellPct`, `autoSellCdUntil`, `manualSellCdUntil`, `protectTiers`,
  `protectClasses`, `protectUnlocked`, `noSellItems`, `lootSkip`, `supplyFlags`, `rev`.
- Rarity protection (`protecttiers` / `protectclasses`) is a **paid store unlock**
  (`protect: 36994`, sibling of `autosell: 60852`), not a missing feature.
- `noSellItems` is name-keyed only. There is no attribute-level rule engine anywhere in the game.
- The keep zone is physical: *"The BACKPACK is the KEEP zone: selling never touches it."* Pouch
  items are addressed by `hash`, backpack items by `uid`.
