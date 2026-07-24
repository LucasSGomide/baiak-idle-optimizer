# Roadmap — tooling & data

Planned work for this repo.

**Where to start: item 2** (socket capture). Items 3 and 4 are done.

**Item 1 (DOM scraping) is dropped** — the `Server Log` chat tab caps retained lines and evicts old
ones rather than accumulating, confirmed in-game 2026-07-24. Scraping it fights the cap instead of
avoiding it, and the parsing layer it needs is throwaway work once the socket route lands. Item 2 is
now the starting point, not the follow-up. Handoff notes: [`socket-capture-plan.md`](./socket-capture-plan.md).

**The immunity conflict no longer drives this.** In-game bestiary evidence has moved it from open to
probable-`OVERRIDE` (see [`wiki/10`](./wiki/10-hunts-e-monstros.md)); the remaining confirmation is a
single earth hit that any captured hunt yields for free. Build capture for what nothing else can
reach: measured crit rate, the Onslaught (`fatal`) proc rate, the physical-vs-holy split, damage
taken by element, and the before/after on the respec.

Context for items 1–3: [`wiki/09-api-e-combat-log.md`](./wiki/09-api-e-combat-log.md).

---

## 1. Combat log tracker (chat / Server Log scraper) — ❌ DROPPED

**Status:** ❌ **dropped 2026-07-24** · superseded by item 2

**Why:** the `Server Log` tab does **not accumulate** — it retains a capped number of lines and
evicts the oldest, verified in-game. The "risk" noted below turned out to be the defining constraint,
not a margin case. A poller would have to out-run eviction for the whole hunt, and every line it
recovered would still be locale-formatted, rounded and i18n-fragile. The socket route (item 2) sees
every event as it arrives regardless of what the chat UI retains, and needs no parsing layer at all.

**Still useful from this section:** the report spec below is the deliverable either way — item 2
should produce exactly these reports, just from typed data instead of parsed strings.

### Goal
Turn the continuously-logged battle data in the chat window into measured build numbers. Support two modes:

- **Windowed** — capture for N minutes, emit a report. The primary use: a before/after on the same hunt to prove a respec worked.
- **Realtime** — tail the log and print a rolling summary while a hunt runs.

### Approach
The `Server Log` chat tab receives a rendered line for every combat event, always on. Poll that tab's DOM, diff against what's already captured, parse each line into a structured event, append to a session file.

Parse target (fields recoverable from the rendered string):

| Field | From |
|---|---|
| actor | `seu Paladin` / `seu Druid` |
| kind | `causa ... de dano` → dealt · `perde ... de vida` → taken · `absorve ... de mana` → shield |
| amount | the number (strip pt-BR `.` separators) |
| element | `(sagrado)` `(físico)` `(gelo)` `(terra)` `(fogo)` `(energia)` `(morte)` |
| crit / fatal | `[crítico]` `[fatal]` — **`fatal` is the Onslaught proc** |
| killed | `— derrotado!` |
| target | mob name |

### Report it should produce
- Damage by actor, and each actor's **share of party damage**
- **Damage by element per actor** → the auto-attack vs spell split (physical = spear shots + Ethereal Spear; holy = Divine Caldera + Divine Barrage)
- **Measured crit rate** and **fatal/Onslaught proc rate** — neither is observable any other way
- **Damage taken grouped by element** → tells you exactly which `Protect` imbuement to run, without needing the un-scraped hunts page
- Whether `crit:true` ever appears on a holy line → answers "do crits apply to spells?", still an open question in the RP build

### Risks / unknowns
- ❌ **This one killed the item.** The tab caps retained lines and evicts the oldest — confirmed
  in-game 2026-07-24. It does not accumulate, so a windowed capture cannot be reconstructed after
  the fact and a poller must continuously out-run eviction.
- Locale-formatted and rounded numbers; totals will be approximate at the margin.
- Line formats are i18n strings and will change if the game's Portuguese copy changes. Parse defensively and fail loudly on unmatched lines rather than silently dropping them.
- Must stay read-only. Reading the chat tab is fine; do not send chat or click anything that changes game state.

### Definition of done
`before.json` and `after.json` for the same hunt, and a diff report answering: did the Divine Hybrid respec actually beat the glass cannon?

---

## 2. Socket event tracker (Colyseus)

**Status:** not started — **this is now the starting point** · **Effort:** medium-high · **Value:** high

> Working notes and open questions for the build session: [`socket-capture-plan.md`](./socket-capture-plan.md) (temporary — fold into this file once built).

### Goal
Read the **raw** `combatlog` objects off the game socket instead of parsing rendered text. Same reports as #1 but exact: typed numbers, no locale, no rounding, no i18n fragility.

### Why it's better than the chat route
The server pushes `onMessage("combatlog", entries[])` with structured fields (`k`, `voc`, `amount`, `el`, `crit`, `fatal`, `killed`, `foe`, `hp`, `mana`). The chat line is a lossy rendering of exactly that object. Going to the source removes the entire parsing layer.

It would also expose **every other socket message**, not just combat — loot, forge results, boss state, deaths, XP. Far more than the combat log alone.

### Approach
Endpoint: **`wss://baiakidle.com/rt`** (built as `wss://${location.host}/rt`; the `ws://127.0.0.1:2567` in the bundle is the Colyseus dev default, not live).

The Colyseus room object is module-scoped and unreachable from `window`, so it can't be grabbed after the fact. Options, roughly in order of promise:

1. **Patch `WebSocket.prototype.addEventListener` / the `message` handler before the room connects**, then decode frames. Needs the hook installed at page load — i.e. before or during navigation, not on an already-running tab.
2. **Wrap the global `WebSocket` constructor** at document-start to capture the instance, then tee its messages to a buffer readable from `window`.
3. Decode the Colyseus schema binary format. The bundle ships `@colyseus/schema`; state patches are binary and versioned, so this is the most work and the most brittle.

Note messages may be schema-encoded binary rather than JSON — verify before committing to an approach.

### Risks / unknowns
- **Requires a page reload to install the hook**, which interrupts an active hunt. Coordinate with the user first; never reload their session unprompted.
- Bundle hashes and internals change on deploy; anything offset-based will rot.
- Strictly read-only: observe frames, never inject or send any.

### Sequencing
~~Build #1 first.~~ **Revised 2026-07-24:** #1 is dropped (the chat tab evicts lines rather than
accumulating), so #2 is the only route. It still owes the report format specified under item 1 —
that spec survives, only the data source changed.

---

## 3. HTTP API investigation

**Status:** ✅ **DONE (2026-07-24)** — `characters.list` returns everything; automated in `.claude/skills/character-snapshot/scripts/fetch_characters.py`

### What's already known
The tRPC surface has been enumerated from client call sites — 14 routers (`account`, `admin`, `adminConfig`, `arena`, `auction`, `auth`, `boss`, `broadcasts`, `characters`, `coin`, `donate`, `guild`, `market`, `updates`) — and it carries **no combat, hunt, monster or item data**. Gameplay lives on the socket. So this API will not answer damage questions.

### Outcome
**`characters.list` answered everything at once** — it returns talent tree ranks, full equipment (rarity tier, rolled attribute ids+levels, imbuements with tier and remaining hunt-time), skills, Helper config, rotation, prey and bestiary. UI scraping is retired.

It also corrected the **ANY-of prereq rule** (`wiki/05` said all-of), which makes deep tree nodes cheaper to reach than previously assumed.

**Known gap in this data:** `helper.healSpell` is an empty string when the UI is set to **automatic** — the API does not represent "automatic" as a distinct value. An empty `healSpell` therefore does **not** mean no heal is configured. Same ambiguity on items: an absent `imbues` array can mean either empty slots or *no slots at all*. Don't infer misconfiguration from missing fields here.

### Still worth investigating
- **`account.prefs`** — client settings, possibly analyser configuration. Needs the token.
- ~~**`market.*` / `auction.*`** — item price discovery.~~ **Closed 2026-07-24:** `market.config` and
  `auction.config` are public and both report **`enabled: false`**. Trading is off, so there are no
  prices to discover yet. Recheck after launch.
- **`boss.activeFor`** — boss availability/timers, relevant to farming Legendary/Mythical drops.
  **Now the single highest-value remaining call**; needs the token (use the `character-snapshot` flow).
- ✅ **`adminConfig.*` is public** — `monsterMult` turned out to matter a lot (live monsters have 2×
  HP and 2× attack vs the bundle's base stats). Automated in `scripts/fetch_server_config.py`.

### Remaining approach
A **Postman collection is ready to import**: [`api/baiak-idle.postman_collection.json`](./api/baiak-idle.postman_collection.json) — **complete coverage of all 46 read-only queries** across the 14 routers (updated 2026-07-24 from a full enumeration of the game bundle's call sites), bearer auth, paste the token into a variable. **All 43 mutations are now included too**, tiered by risk (⚠️ reversible / 🛑 destructive / 💀 spends real assets) and **armed-off by default** — a pre-request script blocks every POST until `armMutations` is set. Wire format is confirmed: tRPC v10, no transformer, `GET ?batch=1&input={"0":<input>}`, response `[{"result":{"data":...}}]`.

Folder `05 — Config & meta` holds the **🔓 unauthenticated** endpoints — usable with an empty `token`, and all 13 verified working as written.

Run `auth.me` first to validate the token, then work through the ★-marked requests and record the response shapes back into `wiki/09`.

Passive DevTools observation while navigating the UI is the complementary method for procedures whose input shape isn't known.

### Hard constraint
**Never replay authenticated tRPC calls.** The session token in `localStorage` authorises market, auction, coin and guild *mutations*. A malformed or mis-targeted replay could list, sell, or spend real assets. Read-only observation of traffic the game makes on its own is the only acceptable method here.

---

## 4. Hunt catalog & monster resistance table → cherry-pick hunts

**Status:** ✅ **DONE (2026-07-24)** — [`wiki/10-hunts-e-monstros.md`](./wiki/10-hunts-e-monstros.md), data in `data/`, regenerate with `scripts/extract_catalog.py`

### Outcome
**The client bundle had both datasets in full** — 60 hunts and 276 monsters with HP, exp, armor,
resistances, abilities and loot. Neither the wiki scrape (step 1) nor the bestiary (step 3) was
needed; the bundle is a primary source. Answers delivered:

- **Druid element: ice**, decisively — 0.971 vs 0.881 average party multiplier, and earth is crippled
  on the best hunts (Dragon Lair 0.20, Wyrm 0.25).
- **Best hunt: Asuras (lvl 150)** — ~+84% XP ceiling and +39% gold ceiling over the current
  Glooth Bandit hunt. Dark Torturer has higher ceilings but 1.8× the HP per mob.
- **Protect Physical** generally (42% of incoming damage), **Protect Death** if Asuras/Grim Reaper
  becomes the home hunt (63–83% death there).
- **Paladin elemental imbuement: holy** — best or tied-best on 4 of 6 shortlisted hunts.

**Open, and now the top reason to build item 1:** the bundle ships two monster tables, and the one
that wins the merge **drops a 100% immunity for 60 monsters** (incl. `glooth_bandit` earth,
`giant_spider` earth, `wyrm` energy). Combat is server-authoritative, so which table the server uses
cannot be settled from the client. One earth spell at a Glooth Bandit in the combat log settles it.

### Goal
Build an **a-priori catalog** so hunts can be ranked **without visiting them**. Two datasets, neither of which exists in `wiki/` yet:

1. **Hunt list** — every hunt/phase: level range, unlock conditions, monsters present, room bosses, and its **focus (profit vs XP)**. The game surfaces this distinction; the Hunt Analyser then confirms it empirically (XP/h vs balance/h).
2. **Monster table** — per monster: HP, damage type(s) dealt, and **resistances/weaknesses** across physical, fire, ice, earth, energy, holy, death.

### Why a catalog, not measurement
Measuring from the combat log (item 1) only tells you about hunts **you already run**. It cannot rank hunts you haven't tried, which is exactly the decision to be made — and visiting each one to find out is the cost this is meant to avoid. **The catalog is the discovery tool; the combat log is the validation tool.** They are not substitutes, and item 4 does not depend on item 1.

### The matching key — this party's damage profile
| Character | Damage elements |
|---|---|
| Elder Druid | **ice**, **earth** (spell school; see the unresolved ice-vs-earth decision) |
| Royal Paladin (Divine Hybrid) | **physical** (spear + Ethereal Spear), **holy** (Divine Caldera, Divine Barrage) |

Combined coverage: **physical · holy · ice · earth**. Blind spots: **fire, energy, death** — currently only reachable via attack runes (`adori mas flam` / `adori mas vis`) or an elemental damage imbuement.

**Selection rule:** prefer hunts whose monsters are *weak* to physical/holy/ice/earth and *don't resist* them; avoid hunts built around fire/energy/death weaknesses. This also feeds three decisions already open elsewhere:
- Which `Protect <element>` to imbue → from the monsters' **damage dealt**
- Which single elemental damage imbuement on the Paladin's weapon → from the monsters' **weaknesses**
- The Druid's **ice vs earth** lock → whichever element the hunts actually worth farming are weaker to

### Where to look, in order of promise
1. **Wiki pages `lista-de-hunts` / `hunts` / `fases` / `bosses`** — the natural home for hunt structure, level ranges and profit-vs-XP framing. Cheap, and it's the dataset that makes cherry-picking possible at all. **Start here.**
2. **The client bundle** for the monster table. Monster keys are enumerable from `state.progress` (`bst:glooth_bandit`, `bst:dragon_lord`, …); search `index-*.js` for those keys and adjacent `hp` / `armor` / `resist` / `absorb` / `immune` fields and elemental multipliers. The same method already yielded the talent tree, the 32-attribute table and the protection formula.
3. **In-game bestiary / Cyclopedia** — may display resistances once enough kills are banked. The party already has 9,668 `glooth_bandit` and 9,365 `glooth_brigand` kills, so any kill-gated data should be unlocked for those.
4. **tRPC API** — expected dead end (no hunt/monster/bestiary routers). One confirming pass with the Postman collection, no more.

### Combat log's actual role here
Not discovery — **validation and gap-filling**: confirm the catalog's resistance numbers against observed damage on hunts already being run, and settle the protection question for the *current* hunt. Useful, secondary, and independent of building the catalog.

### Definition of done
A `wiki/` file with a monster table and a hunt table, plus a **ranked shortlist for this duo** — best hunts for profit, best for XP, and the element to imbue for each — derived without having to run them all.

---

## Backlog — wiki pages not yet scraped

Ranked by build value. Use the `baiak-wiki-scrape` skill.

| Slug | Unblocks |
|---|---|
| ~~`hunts` / `lista-de-hunts` / `fases`~~ | ~~Item 4's first step~~ — **dropped.** The bundle carries the full hunt list; see `wiki/10` |
| `bosses` | **Item 4's remaining gap.** The 42 `bossKey`s are in `data/hunts.json`, but drop rates and spawn conditions are not in the bundle — needs `boss.activeFor` from the tRPC API |
| `custos-de-consumo` | Ammo gold/shot and rune costs; spear-vs-bow becomes arithmetic |
| `gemas-forja` | Cross-check the forge success formula found in the bundle (`dB × mB`) |
| `pocoes` | Sustain math |
