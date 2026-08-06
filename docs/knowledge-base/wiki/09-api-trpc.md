# The tRPC HTTP API (reverse-engineered)

> Source: DevTools network capture + the client bundle `/jogar/assets/index-<hash>.js` (~2.8 MB)
> Inspected: 2026-07-24 · Read-only. No authenticated request was replayed.
> ⚠️ Undocumented internals. Bundle hashes change on deploy — re-derive rather than trusting stale offsets.

## Two backends, and only one of them is this document

| Layer | Transport | Carries |
|---|---|---|
| **tRPC HTTP API** — `/api/trpc/<router>.<proc>` | HTTPS | Account, characters, guild, market, auction, arena, coins, donations, broadcasts |
| **Colyseus game server** — WebSocket | WS | **All gameplay**: hunting, combat, loot, forge, boss runs |

**Combat is server-authoritative.** During active hunting there are **zero combat-related HTTP
requests** — every damage number arrives over the WebSocket. The client bundle aggregates stats for
display but contains **no damage roll**; `onslaught`, `execute` and `critChance` are defined and
summed for the UI, never consumed in a formula. **The damage formula is not extractable from the
client.**

For the socket — endpoint discovery, wire format, the `combatlog` schema — see
[`tools/socket-capture/internals.md`](../../../tools/socket-capture/internals.md). Nothing about gameplay
is answerable from the API described below.

Also outside tRPC: `/api/things/<kind>/<id>.png` for sprites and `/api/telemetry` (POST).

## Calling it

Client config, confirmed from the bundle:

- **Auth:** `Authorization: Bearer <token>`, token = `localStorage['baiak-idle-token']`
- **No data transformer** — plain JSON in/out (not superjson)
- **Queries:** `GET /api/trpc/<router>.<proc>?batch=1&input={"0":<input>}` · no-input procedures use `input={}`
- **Mutations:** `POST /api/trpc/<router>.<proc>?batch=1`, body `{"0":<input>}`
- **Response:** array — `[{"result":{"data":<value>}}]`; errors carry `data.code` (e.g. `UNAUTHORIZED`)
- Client-side auth-failure detection also matches the strings *"sessão inválida"*, *"token ausente"*, *"não autenticado"*
- A **Cloudflare Turnstile** sitekey (`0x4AAAAAAD1KLtRAtKEsbKdT`) is embedded — login and registration are captcha-gated, so a token has to be copied from a real browser session rather than scripted

Ready-to-import Postman collection: [`api/baiak-idle.postman_collection.json`](../../../api/baiak-idle.postman_collection.json)
— the complete surface, all 46 read-only queries plus all 43 mutations. Folder `05 — Config & meta`
works with no token at all.

## Routers

14 routers, ~80 procedures (re-verified 2026-07-24). Extracted by matching
`.<router>.<proc>.(query|mutate)(` against the bundle — the tRPC proxy builds request paths from
property access, so these names survive minification.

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

**There is no router for combat, hunts, monsters, items or the bestiary.** That is structural, not an
oversight: hunt and monster definitions are static content compiled into the client, and combat
resolves server-side from the same definitions, so there is nothing per-account to serve. That data
is extractable from the bundle instead — see [`wiki/10`](./10-hunts-e-monstros.md).

## ⭐ `characters.list` — the complete character dump

Verified 2026-07-24. No input; returns an array of characters. **This replaces UI scraping entirely**
— automated by `make character-snapshot`, which stores an immutable snapshot per character.

| Path | Contents |
|---|---|
| `id`, `name`, `vocation`, `level`, `experience`, `gold`, `hpMax`, `mpMax` | Identity and core stats |
| `state.skills` | `{magic, fist, melee, distance, shielding}` — exact levels |
| `state.skillTries` | Raw training progress toward the next skill level |
| **`state.tree`** | `{node_id: rank}` — the live talent allocation |
| **`state.equipment.<slot>`** | Per slot: `name`, **`tier`** (0–5), **`attrs: [{id, level}]`**, **`imbues: [{id, tier, ms}]`**, `upLevel`, `uid`, `hash` |
| `state.rotation` / `state.spellMinMobs` | The 4 rotation slots and their mob-count thresholds |
| **`state.helper`** | `healSpell`, `healBelow`, `magicShieldEnabled/Mode`, `targetMode`, `attackPos`, `healFriendVocs` priorities, auto-equip rules |
| `state.hpPotion` / `manaPotion` / `hpBelow` / `manaBelow` | Potion automation |
| `state.boss` | A **separate rotation and helper profile** used for boss fights |
| `state.prey` | Prey slots: `bonus`, `bonusRarity`, `monsterKey`, `timeLeftMs`, reroll options |
| `state.progress` | Bestiary kill counts (`bst:<monster>`) and area progress |
| `state.shared` | Account-wide: inventory, supply/loot-pouch config, `lootSkip` list, autosell settings |
| `state.promoted`, `saveVersion` | Promotion status; save revision |

**Attribute ids** in `attrs` map to the 32-entry table in [`wiki/01`](./01-tiers-raridade.md#attribute-ids-for-reading-api--save-data).
**Imbue tiers** are `1=Basic, 2=Intricate, 3=Powerful`, and `ms` is remaining **hunt time**.

### Two ambiguities that look like misconfiguration and aren't

- **`helper.healSpell` is an empty string when the UI is set to _automatic_.** The API has no distinct
  value for automatic mode, so empty does **not** mean "no heal configured".
- **An absent `imbues` array means either empty slots or _no slots at all_.** The item decides how
  many slots it has; the API doesn't distinguish. Check the item in-game before concluding a slot is
  merely unused.

### It corrected the talent prerequisite rule

The live Paladin tree holds `Marksman` without `Positional Tactics`, `Volley` without `Sharpshooter`,
`Zealot` without `Divine Grace` and `Relentless` without `Crusader` — four independent cases.
**Prereqs are ANY-of, not all-of**; [`wiki/05`](./05-arvore-de-talentos.md) said otherwise and has
been fixed, as has `buildcode.py`. Deep nodes are considerably cheaper to reach than the all-of
reading implied.

## Public (unauthenticated) endpoints

Verified reachable with **no token**. Everything account-scoped (`auth.me`, `characters.list`,
`account.prefs`, `boss.activeFor`) returns `UNAUTHORIZED` instead.

| Endpoint | Returns |
|---|---|
| **`adminConfig.monsterMult`** | **Live server stat multipliers.** monster hp 200% / atk 200% / def 150% / exp 100%; boss 150/200/300/100; stageBoss 300/200/300/**200**. The bundle stores *base* stats — these scale them, so every raw HP figure is half the truth without this |
| `adminConfig.events` | Active global events (e.g. *Bonus Skill* +25% skill) |
| `adminConfig.partySlotPrices` | Party slot 2 = 10,000 · slot 3 = 100,000,000 |
| `adminConfig.betaBanner` | Beta notice copy |
| `market.config` / `auction.config` | Fees and limits — **both currently `enabled: false`**, so item price discovery is not yet possible |
| `admin.storeCatalog` | Store categories/items (despite the router name) |
| `donate.packages` | Coin packages and prices |

Pull them with `scripts/fetch_server_config.py` → `data/server-config.json`.

## Mutations — risk tiers

43 mutations, mapped from call sites 2026-07-24.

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

**Mutations are armed-off in the collection.** A pre-request script blocks every POST unless
`armMutations` = `I UNDERSTAND`; the 💀 calls additionally need `armMoney` = `YES SPEND REAL ASSETS`.
Amounts default to `0` and ids to empty variables, so an unarmed or unfilled request fails validation
rather than transacting.

> **Never replay authenticated tRPC calls from automation.** The session token in `localStorage`
> authorises market, auction, coin and guild mutations. The Postman collection exists for deliberate,
> one-at-a-time manual testing by the account owner — not for scripts.
