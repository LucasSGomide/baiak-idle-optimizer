# API, Game Server & Combat Log (reverse-engineered)

> Source: DevTools network capture + `https://baiakidle.com/jogar/assets/index-Bso2MvjM.js` (2.8 MB client bundle)
> Inspected: 2026-07-24 · Read-only. No authenticated request was replayed.
> ⚠️ Undocumented internals. Bundle hashes change on deploy — re-derive rather than trusting stale offsets.

## Architecture

Two separate backends:

| Layer | Transport | Carries |
|---|---|---|
| **tRPC HTTP API** — `/api/trpc/<router>.<proc>` | HTTPS | Account, characters, guild, market, auction, arena, coins, donations, broadcasts |
| **Colyseus game server** — WebSocket **`wss://baiakidle.com/rt`** | WS | **All gameplay**: hunting, combat, loot, forge, boss runs |

> The production socket URL is built as `${protocol==='https:'?'wss':'ws'}://${location.host}/rt`. A literal `ws://127.0.0.1:2567` also appears in the bundle — that's the **Colyseus dev default, not the endpoint in use**.

Also `/api/things/<kind>/<id>.png` for sprites and `/api/telemetry` (POST).

**Combat is server-authoritative.** During active hunting there were **zero combat-related HTTP requests** — every damage number arrives over the Colyseus socket. The client bundle aggregates stats for display but contains **no damage roll**; `onslaught`, `execute` and `critChance` are defined and summed for the UI, never consumed in a formula. **The damage formula is not extractable from the client.**

### Calling the tRPC API
Client config confirmed from the bundle:

- **Auth:** `Authorization: Bearer <token>`, token = `localStorage['baiak-idle-token']`
- **No data transformer** — plain JSON in/out (not superjson)
- **Queries:** `GET /api/trpc/<router>.<proc>?batch=1&input={"0":<input>}` · no-input procedures use `input={}`
- **Mutations:** `POST /api/trpc/<router>.<proc>?batch=1`, body `{"0":<input>}`
- **Response:** array — `[{"result":{"data":<value>}}]`; errors carry `data.code` (e.g. `UNAUTHORIZED`)
- Auth failure detection in-client also matches the messages *"sessão inválida"*, *"token ausente"*, *"não autenticado"*
- A **Cloudflare Turnstile** sitekey (`0x4AAAAAAD1KLtRAtKEsbKdT`) is embedded — login/registration is captcha-gated, so a token must be copied from a real browser session rather than scripted

Ready-to-import Postman collection: [`api/baiak-idle.postman_collection.json`](../api/baiak-idle.postman_collection.json) — the **complete surface**: all 46 read-only queries plus all 43 mutations. Folder `05 — Config & meta` works with no token at all.

**Mutations are armed-off.** A collection pre-request script blocks every POST unless `armMutations` = `I UNDERSTAND`; the 💀 real-asset calls additionally need `armMoney` = `YES SPEND REAL ASSETS`. Amounts default to `0` and ids to empty variables, so an unarmed or unfilled request fails validation rather than transacting.

### Mutations by risk (43, mapped from call sites 2026-07-24)

| Tier | Count | Examples |
|---|---:|---|
| ⚠️ settings & toggles (reversible) | 10 | `account.savePrefs`, `characters.setPartyConfig`, `guild.setWarOptIn`, `updates.markRead` |
| 🛑 destructive / affects other players | 20 | `guild.disband` (permanent), `guild.transfer` (irrevocable), `guild.kick`, `guild.invite`, `characters.create`, `market.cancelListing` |
| 💀 spends real assets | 13 | `market.checkout` & `donate.checkout` (**real BRL via Pix**), `coin.transferMarketCoins`, `auction.bid`, `market.registerSeller` (**submits Pix key/PII**) |

Most 💀 calls require the account **password + 2FA + a Cloudflare Turnstile token**. The Turnstile
token is only obtainable from a live browser session, which makes them near-impossible to fire from
Postman — treat that as a safety feature, not an obstacle to work around.

**`auction.bid` is the exception: no password, no captcha.** It commits coins up to `maxAmount` as a
proxy bid, making it the easiest money-losing call in the API.

> The old blanket rule "never replay authenticated tRPC calls" still holds for **automation**. The
> collection exists for deliberate, one-at-a-time manual testing by the account owner.

### tRPC routers (from client call sites)
`account`, `admin`, `adminConfig`, `arena`, `auction`, `auth`, `boss`, `broadcasts`, `characters`, `coin`, `donate`, `guild`, `market`, `updates`.

**Nothing for combat, hunts, monsters, or items.** This API cannot answer damage questions.

#### Full enumeration (re-verified 2026-07-24, game bundle `index-Bso2MvjM.js`)

14 routers, ~80 procedures. Extracted by matching `.<router>.<proc>.(query|mutate)(` against the
bundle — the tRPC proxy builds request paths from property access, so these names survive minification.

| Router | Queries | Mutations |
|---|---|---|
| `account` | `prefs`, `lootPouchSlotLog` | `savePrefs` |
| `admin` | `storeCatalog` | — |
| `adminConfig` | **`monsterMult`**, `events`, `partySlotPrices`, `betaBanner` | — |
| `arena` | `me`, `history`, `leaderboard` | — |
| `auction` | `config`, `list`, `mine`, `myBids` | `create`, `createGold`, `bid`, `cancel` |
| `auth` | `me` | `setNickname` |
| `boss` | `activeFor` | — |
| `broadcasts` | `list` | `create`, `markRead` |
| `characters` | `list`, `myParty`, `partyConfig` | `create`, `setPartyConfig` |
| `coin` | `balances`, `ledger` | `convertToCoins`, `transferMarketCoins` |
| `donate` | `packages`, `goals`, `status`, `methods`, `ledger` | `checkout` |
| `guild` | `list`, `mine`, `view`, `wars`, `warState`, `memberLog`, `nameAvailable`, `pendingInvites`, `warPrepPrompt` | 20 mutations (create, invite, kick, war*, …) |
| `market` | `config`, `groupListings`, `showcaseGrouped`, `myListings`, `mySales`, `myOrders`, `orderStatus`, `sellerStatus`, `myPendingReservations` | `createListing`, `createGoldListing`, `checkout`, `cancelListing`, `cancelPurchase`, `registerSeller*`, … |
| `updates` | `unread` | `markRead` |

**Confirms the dead end for hunts/monsters** — there is no such router. See
[`wiki/10`](./10-hunts-e-monstros.md); that data lives only in the bundle.

#### Public (unauthenticated) endpoints

Verified reachable with **no token**. Everything account-scoped (`auth.me`, `characters.list`,
`account.prefs`, `boss.activeFor`) returns `UNAUTHORIZED` instead.

| Endpoint | Returns |
|---|---|
| **`adminConfig.monsterMult`** | **Live server stat multipliers.** monster hp 200% / atk 200% / def 150% / exp 100%; boss 150/200/300/100; stageBoss 300/200/300/**200**. The bundle stores *base* stats — these scale them. |
| `adminConfig.events` | Active global events (e.g. *Bonus Skill* +25% skill) |
| `adminConfig.partySlotPrices` | Party slot 2 = 10,000 · slot 3 = 100,000,000 |
| `adminConfig.betaBanner` | Beta notice copy |
| `market.config` / `auction.config` | Fees and limits — **both currently `enabled: false`**, so item price discovery is not yet possible |
| `admin.storeCatalog` | Store categories/items (despite the router name) |
| `donate.packages` | Coin packages and prices |

Pull them with `scripts/fetch_server_config.py` → `data/server-config.json`. These are GET queries
with no credentials, so no mutation is reachable — the "never replay authenticated calls" rule below
is untouched.

### ⭐ `characters.list` — the complete character dump

Verified 2026-07-24. No input; returns an array of characters. **This replaced UI scraping entirely** — automated in `.claude/skills/character-snapshot/scripts/fetch_characters.py`.

| Path | Contents |
|---|---|
| `id`, `name`, `vocation`, `level`, `experience`, `gold`, `hpMax`, `mpMax` | Identity and core stats |
| `state.skills` | `{magic, fist, melee, distance, shielding}` — exact levels |
| `state.skillTries` | Raw training progress toward the next skill level |
| **`state.tree`** | `{node_id: rank}` — the live talent allocation, directly feedable to `buildcode.py` |
| **`state.equipment.<slot>`** | Per slot: `name`, **`tier`** (0–5), **`attrs: [{id, level}]`**, **`imbues: [{id, tier, ms}]`**, `upLevel`, `uid`, `hash` |
| `state.rotation` / `state.spellMinMobs` | The 4 rotation slots and their mob-count thresholds |
| **`state.helper`** | `healSpell`, `healBelow`, `magicShieldEnabled/Mode`, `targetMode`, `attackPos`, `healFriendVocs` priorities, auto-equip rules |
| `state.hpPotion` / `manaPotion` / `hpBelow` / `manaBelow` | Potion automation |
| `state.boss` | A **separate rotation and helper profile** used for boss fights |
| `state.prey` | Prey slots: `bonus`, `bonusRarity`, `monsterKey`, `timeLeftMs`, reroll options |
| `state.progress` | Bestiary kill counts (`bst:<monster>`) and area progress |
| `state.shared` | Account-wide: inventory, supply/loot-pouch config, `lootSkip` list, autosell settings |
| `state.promoted`, `saveVersion` | Promotion status; save revision |

**Attribute ids** in `attrs` map to the 32-entry rarity table (`l4` in the bundle) — decoded in the fetch script. **Imbue tiers** are `1=Basic, 2=Intricate, 3=Powerful`, and `ms` is remaining **hunt time**.

Other useful procedures: `characters.myParty`, `account.prefs`, `boss.activeFor`, `arena.history`, `market.*` / `auction.*` for item pricing.

### ⚠️ It corrected the prerequisite rule
The live Paladin tree holds `Marksman` without `Positional Tactics`, `Volley` without `Sharpshooter`, `Zealot` without `Divine Grace` and `Relentless` without `Crusader`. **Prereqs are ANY-of, not all-of** — `wiki/05` said otherwise and has been fixed, as has `buildcode.py`. Deep nodes are cheaper to reach than previously assumed.

### Colyseus rooms
`joinOrCreate("hunt")`, `("partyhunt")`, `("city")`, `("chat")`, `("queue")`.

## 🎯 The combat log

The server pushes `onMessage("combatlog", entries[])` — an **array of per-hit events**. This is the highest-fidelity build data available anywhere in the game.

### Entry schema

| Field | Type | Meaning |
|---|---|---|
| `k` | `"dealt"` \| `"taken"` \| `"healSelf"` | Event kind |
| `voc` | vocation key | Which of your characters |
| `amount` | number | Damage dealt (`k:"dealt"`) |
| `el` | `physical` \| `energy` \| `earth` \| `fire` \| `ice` \| `holy` \| `death` | Damage element |
| `foe` | `{kind:"mob", name}` or `{kind, voc, name}` | Target / attacker |
| `crit` | bool | Critical hit |
| **`fatal`** | bool | **Onslaught proc** |
| `killed` | bool | This hit killed the target |
| `hp` | number | Life lost (`k:"taken"`) |
| `mana` | number | Absorbed by Magic Shield before HP (`k:"taken"`) |

Rendered into the **"Server Log"** chat tab as, e.g.:
`seu Paladin causa 1.234 de dano (sagrado) em Glooth Bandit [crítico] — derrotado!`

### What this unlocks

Every open question in the build files becomes measurable:

| Question | How the log answers it |
|---|---|
| **Auto-attack vs spell damage split** | Sum `amount` by `el`. Physical = spear/bow shots + Ethereal Spear (`exori con` is physical); holy = Divine Caldera + Divine Barrage |
| **Real crit rate** | `count(crit)/count(dealt)` — measured, not inferred from the bonuses panel |
| **Onslaught value** | `count(fatal)/count(dealt)` — the only way to observe this proc |
| **Which `Protect` element to imbue** | Group `k:"taken"` by `el`. Answers the "match to the hunt" placeholder **without needing the hunts wiki page** |
| **Whether a rune beats a holy spell** | Compare `el:fire` (Great Fireball rune) vs `el:holy` totals per slot config |
| **Does crit apply to spells?** | Check whether `crit:true` ever appears on a holy-element entry |

### Capturing it

**The chat window logs battle data continuously.** The chat panel at the bottom of the game screen has tabs (`Geral`, `Comunicados`, `Help`, `Market`, **`Server Log`**), and the `Server Log` tab receives a rendered line for **every combat event, continuously, for as long as the game is open**. It is a live, always-on damage feed — not something that has to be switched on or requested.

Rendered lines look like:
```
seu Paladin causa 1.234 de dano (sagrado) em Glooth Bandit [crítico] — derrotado!
seu Paladin perde 210 de vida por Glooth Bandit (físico)
Escudo mágico de seu Druid absorve 180 de mana de Glooth Bandit
```

Every field in the schema above survives into the string: amount, element (localised — `sagrado`/`físico`/`gelo`/…), `[crítico, fatal]` tags, target name, and the `— derrotado!` kill marker. Numbers are locale-formatted (`1.234` in pt-BR), so strip separators when parsing.

**Two capture routes, and a tool is planned for each** — see [`roadmap.md`](../roadmap.md):

| Route | Fidelity | Difficulty |
|---|---|---|
| **Scrape the `Server Log` tab DOM** on a poll, parse the rendered lines | Good — all fields recoverable, but localised and lossy on rounding | Low — works today with existing browser tools |
| **Hook the Colyseus socket** and read raw `combatlog` objects | Perfect — typed numbers, no parsing, no locale | Higher — the room is module-scoped and unreachable from `window`; needs a `WebSocket`/decoder hook installed before the room connects |

The DOM route is the pragmatic starting point; the socket route is the better long-term instrument.

## Other findings in the bundle

### Confirmed formulas
- **Protection stacking** — `ho(a,b) = a + b - a*b/100`. Exactly the multiplicative stacking `01-tiers-raridade.md` describes. Applies to both `Protect All` (attr id 11) and per-element absorb.
- **Attribute scaling is strictly linear** — `bonus × level`, no diminishing returns. The per-level values in `01-tiers-raridade.md` are exact.
- **Item upgrade** — weapon `atkPct += upLevel × 1`; armor `armorFlat += baseDef × upLevel × 0.005`. Matches the wiki (+1%/level weapon, +0.5%/level armor).

### Spell element is parsed from the words
`/san/ → holy · /flam/ → fire · /frigo/ → ice · /tera/ → earth · /vis/ → energy · /mort/ → death · /exura/ → heal · else physical`

⇒ **`exori con` and `exori gran con` (Ethereal Spear) are PHYSICAL, not holy.** Only `exevo mas san` (Divine Caldera) and `exori dir san` (Divine Barrage) are holy. This matters for how much of the Paladin's kit the holy branch actually buffs.

### Rarity attributes roll uniformly at random
`hB(tier, rng)` picks `attrs` ids at random from the **full 32-attribute pool**, each starting at level 1. There is no weighting toward useful stats — farming a specific attribute is pure RNG across 32 options, which is the real argument for the "only level S/A attributes" Forge discipline.

### Tree node data is in the bundle
Full node definitions with `per:{...}` effects, confirming `.claude/skills/tibia-idle-build/scripts/nodes.json`. Note the tree distinguishes `spellDmgPct` from `elementDmgPct:{holy:...}` — **`Blessed Ammunition` is `elementDmgPct:{holy:1}`**, i.e. it boosts holy damage from *any* source, not just spells.

### Forge success chance
`dB = [60,50,40,30,20,10,7,5,4,3,2,1]` (by level) × `mB = [1,1.5,1.3,1.15,1,1]` (by tier), capped at 100 — so upgrade success falls steeply with level, and mid tiers get a bonus. Needs cross-checking against the un-scraped `gemas-forja` page.

---

## Notes for my Druid + Paladin build

- **The combat log replaces guesswork.** Every "open question worth testing" in `builds/rp-171-divine-hybrid-spear-shield.md` is answerable by capturing a few minutes of Server Log before and after the respec.
- **Capture a baseline before respeccing.** A before/after on the same hunt is the only honest measurement of whether the Divine Hybrid actually beats the glass cannon.
- **Ethereal Spear being physical revises the holy case.** The Paladin's kit splits: physical (spear shots + `exori con` + `exori gran con`) vs holy (Divine Caldera + Divine Barrage). Since the live snapshot showed **physical at only ~10% of party damage**, the holy spells are likely already carrying most of the Paladin's output — which strengthens the respec, but means `Might`'s 6 ranks are scaling a small base. Confirm with the log and consider shifting those points into `Blessed Ammunition`.
- **Don't replay authenticated tRPC calls.** The session token in `localStorage` authorises market, auction and coin mutations. Read-only inspection only.
- **Tooling to actually exploit this is planned, not built** — see [`roadmap.md`](../roadmap.md): a chat/Server Log tracker (item 1), a socket event tracker (item 2), and a deeper pass on the HTTP API to see whether `characters.list` exposes equipped items and rolled attributes (item 3).
