# Roadmap — tooling & data

Planned work on this repo's tooling and knowledge base. Decisions about the party live in
[`party.md`](./party.md), not here.

**Where to start:** everything below is built. The outstanding work is the **post-respec capture** —
respec the Paladin to [`rp-183`](./builds/rp-183-divine-hybrid-spear-shield.md), hunt the same place
for a comparable window (`make socket-capture label=post-respec`), and `make capture-compare` it
against the baseline in
[`measurements/`](./measurements/). That diff is the only honest test of the build.

---

## Done

### 1. Combat log tracker via the chat DOM — ❌ dropped 2026-07-24

The `Server Log` chat tab retains a capped number of lines and **evicts the oldest** rather than
accumulating, verified in-game. A poller would have to out-run eviction for a whole hunt, and every
line it recovered would still be pt-BR-formatted, rounded and i18n-fragile. Superseded by item 2,
which sees every event as it arrives regardless of what the UI retains.

**What survived:** the report specification. It is what `report.py` produces, just from typed data
instead of parsed strings.

### 2. Socket event tracker (Colyseus) — ✅ built and proven

[`tools/socket-capture/`](./tools/socket-capture/) — Tampermonkey userscript wrapping `WebSocket` at
`document-start`, a stdlib HTTP sink, `report.py` (+ `--diff`), and `selftest.mjs`. Run it via that
folder's [README](./tools/socket-capture/README.md); the wire format and design rationale are in
[`internals.md`](./tools/socket-capture/internals.md).

Two things it settled that nothing else could have: the payloads are **plain msgpack** (no msgpackr
records, so a ~100-line dependency-free decoder suffices), and the live socket path is **sharded**
(`/rt2-9/…`, `/rt3-6/…`) rather than the `/rt` the bundle advertises — not derivable without
observing it.

First capture: 2026-07-25, 42 minutes, 11,598 combat entries →
[`measurements/2026-07-25-glooth-baseline.md`](./measurements/2026-07-25-glooth-baseline.md). What it
resolved is summarised in [`party.md`](./party.md#measured-facts).

### 3. HTTP API investigation — ✅ done 2026-07-24

`characters.list` returns the entire character: tree ranks, equipment with tiers/attributes/imbuements,
skills, Helper config, rotation, prey, bestiary. UI scraping is retired. Automated in
`.claude/skills/character-snapshot/scripts/fetch_characters.py`; the surface is documented in
[`wiki/09`](./wiki/09-api-trpc.md) and the Postman collection covers all 46 queries and 43 mutations.

It also corrected the **ANY-of prerequisite rule**, making deep tree nodes considerably cheaper to
reach than previously assumed.

**Still worth pulling:** `boss.activeFor` (needs the token) — boss availability and timers, the one
remaining gap for sourcing Legendary/Mythical drops. `account.prefs` is minor.
`market.*` / `auction.*` are closed for now: both report `enabled: false`, so there are no prices to
discover. Recheck after launch.

### 4. Hunt catalog & monster resistance table — ✅ done 2026-07-24

The client bundle carried both datasets in full — 60 hunts and 276 monsters with HP, exp, armor,
resistances, abilities and loot. Neither a wiki scrape nor the bestiary was needed.
[`wiki/10`](./wiki/10-hunts-e-monstros.md) documents the catalog and the ranking method;
`scripts/extract_catalog.py` + `scripts/rank_hunts.py` regenerate and score it.

The `BASE` vs `OVERRIDE` immunity conflict (60 monsters) is **closed as `OVERRIDE`** — earth landed
for 1.7M damage across 2,115 hits on a monster `BASE` records as fully immune.

---

## Open

| # | Item | Notes |
|---|---|---|
| 1 | **Post-respec capture + diff** | The one thing blocking a verdict on `rp-183`. Needs a respec first |
| 2 | `boss.activeFor` | Token-gated. Boss timers → Legendary/Mythical drop sourcing |
| 3 | Extract the Knight / Sorcerer / Monk trees | `nodes.json` and `wiki/05` cover Paladin and Druid only. Needed before this knowledge base is useful to anyone else |
| 4 | Find how the in-game bonuses panel computes crit chance | It disagrees with the measured 2.48% by a wide margin. Either the panel is wrong or the model is |

### Wiki pages not yet scraped

Use the `baiak-wiki-scrape` skill. Ranked by value.

| Slug | Unblocks |
|---|---|
| `bosses` | Drop rates and spawn conditions — not in the bundle. The 42 `bossKey`s are already in `data/hunts.json` |
| `custos-de-consumo` | Ammo gold/shot and rune costs; spear-vs-bow becomes arithmetic instead of argument |
| `gemas-forja` | Cross-check the forge success formula extracted from the bundle ([`wiki/01`](./wiki/01-tiers-raridade.md#forge-success-chance)) |
| `pocoes` | Sustain math — the baseline capture burned 896 mana potions in 42 minutes |

~~`hunts` / `lista-de-hunts` / `fases`~~ — dropped; the bundle carries the full hunt list.
