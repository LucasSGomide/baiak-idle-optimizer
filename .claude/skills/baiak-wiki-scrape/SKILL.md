---
name: baiak-wiki-scrape
description: Scrape a baiakidle.com wiki page into docs/knowledge-base/wiki/, or read live game state from the running game tab. Use when the user shares a baiakidle.com wiki URL, asks to document a game mechanic, asks to check what's happening in-game, or when a build decision needs data the docs/knowledge-base/wiki/ folder doesn't have yet.
---

# Scraping Baiak Idle

Two sources: the **wiki pages** (static docs, `baiakidle.com/#/wiki/<slug>`) and the **live game**
(`baiakidle.com/jogar/`, when the user's characters are online). The live game beats the wiki
whenever they disagree.

## A. Wiki pages

### Fetch
The site is a **hash-routed SPA** — `WebFetch` returns an empty shell. Use the browser:

```
Skill(claude-in-chrome)
ToolSearch "select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__get_page_text,mcp__claude-in-chrome__computer,mcp__claude-in-chrome__javascript_tool"
tabs_context_mcp {createIfEmpty:true} → navigate → get_page_text
```

`get_page_text` returns the whole article cleanly. Screenshots are rarely needed for wiki pages.

### Pages not yet scraped
Known slugs seen in "CONTINUE LENDO" footers, in rough build-value order:

| Slug | Why it matters |
|---|---|
| `hunts` / `lista-de-hunts` / `fases` | Every "Protect \<hunt element\>" in a build file is a placeholder until this exists |
| `bosses` | Legendary/Mythical only drop from bosses — this is the farm plan |
| `custos-de-consumo` | Ammo gold/shot, rune costs. Bow damage *is* ammo damage |
| `gemas-forja` | Forge/gem costs — the "Forge discipline" advice is currently asserted, not calculated |
| `pocoes` | Sustain math |
| `mochila-loot-pouch`, `ouro-loot-morte` | Economy |

Already in `docs/knowledge-base/wiki/`: tiers-raridade (01), build-tree (02), imbuements (03), vocacoes (04),
build-simulator (05), build-analysis (06), magias (07), equipamentos (08).

### File format
Write to `docs/knowledge-base/wiki/NN-<slug>.md`, continuing the numbering. Match the existing files exactly:

```markdown
# <Portuguese title> (<English gloss>)

> Source: https://baiakidle.com/#/wiki/<slug>
> Scraped: <YYYY-MM-DD> · Focus: Elder Druid + Royal Paladin optimization

<Body: translate to English, keep Portuguese spell words / item names / UI labels verbatim.
Preserve every table as a table. Keep the site's own warning callouts as blockquotes —
they carry the mechanics that break builds.>

---

## Notes for my Druid + Paladin build

<The point of the file. What this page changes about the current builds, with concrete
consequences. Cross-link other wiki files and docs/knowledge-base/builds/ with relative links.>
```

### Rules
- **Translate prose, preserve identifiers.** `exevo mas san` and `diamond arrow` stay as-is.
- **Never drop a number.** Costs, percentages, level requirements and per-tier values are the
  reason the file exists.
- **Flag contradictions loudly.** If the new page contradicts an existing `docs/knowledge-base/wiki/` file or a
  `docs/knowledge-base/builds/` assumption, add a `> **⚠️**` callout naming both files, and then go fix the other file
  in the same session. See the shield error in `04-vocacoes.md` / `08-equipamentos.md` for the format.
- **The wiki has confirmed errors.** In-game testing wins. When correcting, keep the site's original
  wording quoted or struck through and date the correction, so the user can report it upstream.

## B. Live game state

The game tab (`/jogar/`) is the highest-quality data source in the project — it is ground truth
about what is *actually* happening, not what the docs claim.

### Rules — read-only

- **Never** click anything that changes game state: equipment, rotation slots, Helper settings,
  respec, Store, market, or anything costing gold. Panel expand/collapse is fine.
- **Restore any UI you toggled** before finishing.
- **`localStorage` holds `baiak-idle-token` and `baiak-idle-acct` — never read, log, or transmit
  these.** They are credentials. `baiak.shooterPresets.v1` is safe and useful.
- There is **no global game object** — the bundle is module-scoped. `window` inspection returns
  nothing useful. Read the DOM and screenshots instead.
- Panel text is often in split/pseudo elements, so `querySelector` text matching frequently fails.
  **Screenshot + `zoom` is more reliable than DOM scraping** for the analyser panels.

### What's worth reading

| Panel | Data | Build relevance |
|---|---|---|
| **DAMAGE** | per-character DPS + session total, and a party damage breakdown by element | The single best build-quality signal. Element rows have hover tooltips (`Physical`, etc.) |
| **SKILLS** → per character | Level, HP, Mana, Capacity, Tactics, and skill levels (Magic/Fist/Melee/Distance/Shielding) | Validates stat formulas and confirms the skills a build assumes |
| **SKILLS** → `BÔNUS (ITENS + BUILD + BOOSTS)` | Aggregated totals: Ataque, Chance de crítico, Dano crítico, Life/Mana Leech, Velocidade de ataque, Dano \<element\>, Proteção \<element\> | **The real numbers a tier list should be rated against.** Subtract the tree's contribution to infer what gear/imbuements are providing |
| **HUNT ANALYZER** | XP/h, kills, loot, supplies, balance | Whether a hunt is profitable |
| **SUPPLY ANALYSER** | gold/hour burn, consumable counts | Ammo and rune costs |
| **DAMAGE TAKEN** | incoming damage | Which element to put on protection imbuements — the thing hunts data would otherwise answer |
| `localStorage['baiak.shooterPresets.v1']` | rotation presets per character id: spell words + `minMobs` | Confirms what is *actually* slotted, vs what a build file assumes |

### Deriving gear contribution
The bonuses panel sums items + build + boosts. Run the build through
`buildcode.py encode` to get the tree's contribution, then subtract:

> panel `Life Leech +25.4%` − tree `lifeLeech 0` → ~25% from gear ⇒ Powerful Vampirism is equipped.
> panel `Chance de crítico +8.2%` − tree `critChance +2%` → 6.2% from gear ⇒ Strike (+5%) + ~1.2% rolled.

This is how you audit gear without opening a single item tooltip.

⚠️ **The panel's crit number does not match measured crit rate** — it implied several times the
2.48% seen on the wire. Use the subtraction above to identify *which* imbuements and rolls are
present, but do not treat the panel's percentages as the effective rate.

### The combat log — best data in the game
The server pushes per-hit events (`amount`, `el`, `crit`, `fatal`, `killed`, `foe`) over the game
socket. Capturing them measures the auto-attack vs spell split, real crit rate, Onslaught proc rate,
and which element is actually damaging you.

**Do not scrape the `Server Log` chat tab** — it evicts old lines rather than accumulating, and its
numbers are locale-formatted and rounded. Use [`tools/socket-capture/`](../../../tools/socket-capture/)
instead; the entry schema is in
[its internals doc](../../../tools/socket-capture/internals.md#combatlog-entry-schema) and measured
numbers belong in the knowledge base — see
[`docs/knowledge-base/stat-weights.md`](../../../docs/knowledge-base/stat-weights.md) for the shape
of a measurement record.

**Capture a baseline before any respec** — a before/after on the same hunt is the only honest
measure of whether a build change worked.

### API boundaries
- Gameplay runs on a **Colyseus WebSocket**, not the HTTP API. The tRPC routers (`/api/trpc/...`)
  cover account/social/economy only — **no combat, hunt, monster or item data**.
- **Never replay authenticated tRPC calls.** The session token authorises market, auction and coin
  mutations. Inspection is read-only.
- The client bundle contains **no damage formula** — combat is server-authoritative. Don't go looking
  for it again; it isn't there.

### Snapshot it
Character state is not written to markdown any more — `make character-snapshot` stores an immutable
snapshot per character in the database, and the app reads it from there. Build files should cite the
snapshot rather than restating numbers, so a stale build is obvious when the snapshot moves.
