# Talent tree reference — node data, cost model, build codes

> Source: https://baiakidle.com/#/build (data extracted from the app JS bundle + verified live in-simulator)
> Scraped: 2026-07-24 · Purpose: complete system map to plan/simulate any build combination and generate importable build codes.
>
> Covers the **Paladin and Druid** trees only. Knight, Sorcerer and Monk have not been extracted.
> [`wiki/02`](./02-build-tree.md) is the vocation-agnostic overview (node types, respec costs, themes);
> this file is the extracted detail. The machine-readable copy of the node tables below lives in
> `.claude/skills/tibia-idle-build/scripts/nodes.json` and is what `buildcode.py` reads — **that file
> is canonical**; keep the two in sync if either changes.

---

## Point budget & cost model (VERIFIED)

- **You get 1 talent point per level** (retroactive). Level N → N points available per character (confirmed in-simulator).
- **Small node:** ranks 1..maxRank(10). **Rank r costs `r × cost`** points.
  - Verified live: Might (cost 1) — rank1=1, rank2=+2, rank3=+3, rank4=+4 (cumulative 1/3/6/10).
  - Maxing a small node to rank 10 costs `55 × cost`: **55 pts (cost 1), 110 pts (cost 2), 165 pts (cost 3)**.
  - Partial ranks are cheap early and get expensive — first rank of a cost-1 node is 1 pt, 10th rank is 10 pts.
- **Notable (perk):** single rank, **fixed cost** (50–300 pts).
- **Prereqs (`requires`)**: to allocate a node you must have ≥1 rank in **at least ONE** of the listed prerequisites. Lines can be climbed in both directions.

> **🔴 CORRECTION (2026-07-24).** This originally read *"≥1 rank in **each** listed prerequisite"* — **that was wrong**. Verified against the live Paladin build returned by the `characters.list` API, which holds `Marksman` without `Positional Tactics`, `Volley` without `Sharpshooter`, `Zealot` without `Divine Grace`, and `Relentless` without `Crusader` — four independent cases. Prereqs are **ANY-of**.
>
> **Why it matters:** deep nodes are considerably cheaper to reach than the all-of reading implied. `Divine Caldera` needs `Lifesteal Shot` **or** `Hunter's Pace`, not both — so the whole `Scavenger → Hunter's Pace` branch can be skipped. `buildcode.py` has been fixed to match.
- **Full-tree cost (all ranks + all notables):** Paladin **4,525**, Druid **4,370** (formula reproduces the app's displayed totals exactly).

**Every build is a tight selection problem.** A full tree costs ~4,400–4,500 points, so even a
level-200 character has ~4.4% of one. At any realistic level you can afford roughly 2–4 notables plus
a spread of small nodes at low ranks, *or* concentrate points into fewer nodes at high ranks.

**The efficiency law:** a small node's rank *r* costs `r × baseCost`, so **rank 1 is always the best
value and rank 10 the worst**. Ranks 1–4 of a cost-1 node buy 4 ranks for 10 points; rank 10 alone
buys 1 rank for 10 points. Spreading low ranks across several cheap nodes beats maxing one node,
unless a specific node is far and away your best multiplier.

### Rough per-target rank costs (cumulative, to reach rank R)
| Reach rank R | cost 1 node | cost 2 node | cost 3 node |
|---|---|---|---|
| R=1 | 1 | 2 | 3 |
| R=3 | 6 | 12 | 18 |
| R=5 | 15 | 30 | 45 |
| R=10 (max) | 55 | 110 | 165 |

---

## Effect key legend (per-rank stat notation from the app)

| Key | Meaning |
|---|---|
| `atkPct` | +% weapon/basic attack |
| `spellDmgPct` | +% spell damage |
| `spellHealPct` | +% healing from spells |
| `critChance` | +% crit chance |
| `critDmg` | +% crit damage |
| `attackSpeedPct` | +% attack speed |
| `hpPct` / `manaPct` | +% max HP / max mana |
| `hpRegenPct` | +% HP regen |
| `lifeLeech` / `manaLeech` | +% life / mana leech |
| `elementDmgPct:{el:x}` | +x% damage of that element (fire/ice/earth/energy/holy/death/physical) |
| `absorbPct:{el:x}` | +x% absorb (protect) of that element |
| `absorbPct:Me(x)` | +x% absorb of **ALL 7 elements** (physical, energy, earth, fire, ice, holy, death) — the "Protect All" helper |
| `defFlat` / `armorFlat` | +flat defense / armor |
| `lootPct` / `expPct` | +% gold loot / +% XP |
| `special:{key,value}` | unique mechanic (see below) |

**Special mechanics:**
- `precision` — % chance to fire a full SECOND shot (double shot). Stacks across Double Shot I/II/III.
- `execute` — +% damage vs monsters below 25% HP.
- `chain` — rod auto-attack JUMPS to +N nearby monsters (60% damage).
- `gift_of_life` — survive a lethal blow, heal 40% HP (60s cooldown).
- `element_pierce` — ignore % of the monster's elemental resistance.
- `tactics` — sharpens combat AI (aim/positioning/reaction); +100 "tactics levels" per rank.

**Grid note:** `tier` = row (0 = roots at top, 11 = avatar capstone at bottom). `col` = column 0–6. Nodes connect diagonally to adjacent tiers.

---

## PALADIN tree (41 nodes) — theme: Holy / Distance / Double Shot

Build code prefix: `BT1-P200-`

| Tier | Node | Kind | Col | MaxRank | Cost/rank | Requires | Per-rank effect |
|---|---|---|---|---|---|---|---|
| 0 | Might | small | 0 | 10 | 1 | — | atk +1.5% |
| 0 | Keen Aim | small | 2 | 10 | 1 | — | crit chance +0.5% |
| 0 | Vitality | small | 4 | 10 | 1 | — | HP +1% |
| 0 | Faith | small | 6 | 10 | 1 | — | mana +1.5% |
| 1 | Rapid Fire | small | 1 | 10 | 1 | Might, Keen Aim | attack speed +1.5% |
| 1 | Holy Ward | small | 5 | 10 | 1 | Vitality, Faith | absorb holy +0.5% |
| 2 | Piercing Bolts | small | 0 | 10 | 1 | Rapid Fire | physical dmg +1% |
| 2 | Power Shot | small | 2 | 10 | 1 | Rapid Fire | crit dmg +2% |
| 2 | Blessed Ammunition | small | 4 | 10 | 1 | Holy Ward | holy dmg +1% |
| 2 | Scavenger | small | 6 | 10 | 1 | Holy Ward | loot +1% |
| 3 | Precision | small | 1 | 10 | 1 | Piercing Bolts, Power Shot | crit chance +0.5% |
| 3 | Lifesteal Shot | small | 3 | 10 | 1 | Power Shot, Blessed Ammunition | life leech +0.4% |
| 3 | Hunter's Pace | small | 5 | 10 | 1 | Scavenger, Blessed Ammunition | exp +1% |
| 4 | **Positional Tactics** | notable | 0 | 1 | 50 | Precision | attack speed +6%, crit chance +3% |
| 4 | Swift Quiver | small | 2 | 10 | 2 | Precision | attack speed +2% |
| 4 | **Divine Caldera** | notable | 4 | 1 | 50 | Lifesteal Shot, Hunter's Pace | spell dmg +6%, holy dmg +4% |
| 4 | Spirit Sip | small | 6 | 10 | 2 | Hunter's Pace | mana leech +0.3% |
| 5 | Marksman | small | 1 | 10 | 2 | Positional Tactics, Swift Quiver | atk +2% |
| 5 | Sanctify | small | 3 | 10 | 2 | Divine Caldera, Lifesteal Shot | holy dmg +1.2% |
| 5 | Aegis | small | 5 | 10 | 2 | Spirit Sip, Divine Caldera | absorb ALL +0.1% |
| 5 | **Double Shot I** | notable | 0 | 1 | 100 | Positional Tactics | special: precision +6% (2nd shot chance) |
| 5 | Battle Tactics | small | 6 | 10 | 2 | Spirit Sip | special: tactics +1 (+100 AI tactics/rank) |
| 6 | **Sharpshooter** | notable | 0 | 1 | 100 | Marksman | crit dmg +15%, crit chance +3% |
| 6 | Deadly Aim | small | 2 | 10 | 2 | Marksman | crit dmg +2.5% |
| 6 | Divine Grace | small | 4 | 10 | 2 | Sanctify, Aegis | HP +1.2% |
| 6 | Holy Ground | small | 6 | 10 | 2 | Aegis | absorb death +0.6%, holy +0.6% |
| 7 | Volley | small | 1 | 10 | 2 | Deadly Aim, Sharpshooter | attack speed +2% |
| 7 | Zealot | small | 3 | 10 | 2 | Divine Grace, Deadly Aim | atk +2% |
| 7 | Reprisal | small | 5 | 10 | 2 | Holy Ground, Divine Grace | def +1.5 (flat) |
| 7 | **Double Shot II** | notable | 0 | 1 | 150 | Double Shot I | special: precision +6% (→12% total 2nd shot) |
| 8 | **Ballistic Mastery** | notable | 0 | 1 | 150 | Volley | special: element_pierce 20% (ignore 20% monster elem resist) |
| 8 | Hawkeye | small | 2 | 10 | 3 | Volley | crit chance +0.8% |
| 8 | Crusader | small | 4 | 10 | 3 | Zealot, Reprisal | holy dmg +1.5% |
| 8 | Bastion | small | 6 | 10 | 3 | Reprisal | absorb ALL +0.15% |
| 9 | **Culling Shot** | notable | 1 | 1 | 200 | Hawkeye, Ballistic Mastery | special: execute +35% (dmg vs <25% HP) |
| 9 | Relentless | small | 3 | 10 | 3 | Hawkeye, Crusader | atk +2.5% |
| 9 | Sacred Bulwark | small | 5 | 10 | 3 | Bastion, Crusader | HP +1.5% |
| 10 | **Divine Grenade** | notable | 2 | 1 | 200 | Relentless, Culling Shot | holy dmg +8%, spell dmg +6% |
| 10 | Lightbringer | small | 4 | 10 | 3 | Sacred Bulwark, Relentless | crit dmg +3% |
| 10 | **Double Shot III** | notable | 0 | 1 | 200 | Double Shot II | special: precision +6% (→18% total 2nd shot) |
| 11 | **Avatar of Light** | notable | 3 | 1 | 300 | Divine Grenade, Lightbringer | atk +10%, holy dmg +6%, absorb ALL +1% |

---

## DRUID tree (39 nodes) — theme: Ice / Earth / Healing / Chain

Build code prefix: `BT1-D200-`

| Tier | Node | Kind | Col | MaxRank | Cost/rank | Requires | Per-rank effect |
|---|---|---|---|---|---|---|---|
| 0 | Nature's Wrath | small | 2 | 10 | 1 | — | spell dmg +2% |
| 0 | Spring | small | 4 | 10 | 1 | — | mana +1.5% |
| 1 | Frost Attunement | small | 1 | 10 | 1 | Nature's Wrath | ice dmg +1% |
| 1 | Terra Attunement | small | 3 | 10 | 1 | Nature's Wrath, Spring | earth dmg +1% |
| 1 | Barkskin | small | 5 | 10 | 1 | Spring | HP +1% |
| 2 | Frostbite | small | 0 | 10 | 1 | Frost Attunement | crit dmg +2% |
| 2 | Mending | small | 2 | 10 | 1 | Frost Attunement, Terra Attunement | spell heal +1% |
| 2 | Fortune | small | 4 | 10 | 1 | Terra Attunement, Barkskin | loot +1% |
| 2 | Sap Life | small | 6 | 10 | 1 | Barkskin | life leech +0.4% |
| 3 | Wild Focus | small | 1 | 10 | 1 | Frostbite, Mending | crit chance +0.5% |
| 3 | Regrowth | small | 3 | 10 | 1 | Mending, Fortune | HP regen +0.15% |
| 3 | Herbalist | small | 5 | 10 | 1 | Fortune, Sap Life | exp +1% |
| 4 | Glacier | small | 0 | 10 | 2 | Wild Focus, Frostbite | ice dmg +1.2% |
| 4 | **Blessing of the Grove** | notable | 2 | 1 | 50 | Regrowth, Wild Focus | HP +6%, spell heal +6% |
| 4 | Thorns | small | 4 | 10 | 2 | Regrowth, Herbalist | earth dmg +1.2% |
| 4 | Lucky Charm | small | 6 | 10 | 2 | Herbalist, Sap Life | loot +1.2% |
| 5 | Winter Heart | small | 1 | 10 | 2 | Glacier, Blessing of the Grove | spell dmg +2.5% |
| 5 | Lifebloom | small | 3 | 10 | 2 | Blessing of the Grove, Thorns | spell heal +1.2% |
| 5 | Windfall | small | 5 | 10 | 2 | Lucky Charm, Thorns | exp +1.2% |
| 5 | **Wild Chain I** | notable | 0 | 1 | 150 | Glacier | special: chain +1 (rod auto jumps to +1 monster, 60% dmg) |
| 5 | Battle Tactics | small | 6 | 10 | 2 | Lucky Charm | special: tactics +1 (+100 AI tactics/rank) |
| 6 | **Hail Storm** | notable | 0 | 1 | 100 | Winter Heart | ice dmg +8%, spell dmg +4% (traveling hailstorm) |
| 6 | Nature's Bond | small | 2 | 10 | 2 | Winter Heart, Lifebloom | mana +2% |
| 6 | **Healing Link** | notable | 4 | 1 | 100 | Lifebloom, Windfall | spell heal +10%, mana +4% |
| 6 | Ice Ward | small | 6 | 10 | 2 | Windfall | absorb ice +0.6%, earth +0.6% |
| 7 | Permafrost | small | 1 | 10 | 2 | Hail Storm, Nature's Bond | crit chance +0.6% |
| 7 | Overgrowth | small | 3 | 10 | 2 | Nature's Bond, Healing Link | earth dmg +1.2% |
| 7 | Stone Skin | small | 5 | 10 | 2 | Ice Ward, Healing Link | absorb ALL +0.1% |
| 7 | **Wild Chain II** | notable | 0 | 1 | 150 | Wild Chain I | special: chain +1 (jumps to another +1 monster) |
| 8 | **Wrath of Nature** | notable | 0 | 1 | 150 | Permafrost | earth dmg +8%, spell dmg +5% |
| 8 | Elder Wisdom | small | 2 | 10 | 3 | Permafrost, Overgrowth | spell dmg +3% |
| 8 | Grove Guardian | small | 4 | 10 | 3 | Overgrowth, Stone Skin | HP +1.5% |
| 8 | Deep Roots | small | 6 | 10 | 3 | Stone Skin | absorb ALL +0.15% |
| 9 | **Twin Bursts** | notable | 1 | 1 | 200 | Elder Wisdom, Wrath of Nature | ice dmg +6%, earth dmg +6% |
| 9 | Lifekeeper | small | 3 | 10 | 3 | Elder Wisdom, Grove Guardian | spell heal +1.5% |
| 9 | World Tree | small | 5 | 10 | 3 | Grove Guardian, Deep Roots | HP regen +0.25% |
| 10 | **Gift of Life** | notable | 2 | 1 | 200 | Lifekeeper, Twin Bursts | special: gift_of_life — survive lethal blow, heal 40% HP (60s CD) |
| 10 | Evergreen | small | 4 | 10 | 3 | World Tree, Lifekeeper | spell dmg +3% |
| 11 | **Avatar of Nature** | notable | 3 | 1 | 300 | Gift of Life, Evergreen | spell dmg +10%, spell heal +8%, absorb ALL +1% |

---

## Reading the trees

**Cost of reaching a notable** = the notable's fixed cost + rank 1 on the single cheapest chain of
prerequisites leading to it (prereqs being ANY-of, not all-of). `buildcode.py` computes this; don't
estimate it by eye, and don't assume a deep node needs its whole column.

**Two notables can share a prerequisite chain**, so the second one costs less than its standalone
unlock number. That is usually the deciding factor between two candidate directions.

**Both trees fork the same way:** a signature mechanic that is expensive and transformative
(Paladin **Double Shot I→II→III**, Druid **Wild Chain I→II**) versus a wide spread of percentage
scaling. The signature chains only pay once you can afford more than the first link — a single
`Double Shot I` at 100 points buys +6% second-shot chance, which loses to 100 points spread across
cost-1 smalls at most levels. They become correct several hundred points later, not at the moment
they first become affordable.

The cost-1 tier-0 to tier-3 nodes are where the point-efficiency lives in both trees.

---

## Import / Export — build code format (REVERSE-ENGINEERED & VERIFIED)

The simulator's "Código da Build" is a portable string. Format:

```
BT1-<VOC><LEVEL>-<PAYLOAD>
```

- `BT1` — format version.
- `<VOC>` — one letter: **K**=Knight, **P**=Paladin, **S**=Sorcerer, **D**=Druid, **M**=Monk.
- `<LEVEL>` — the character level as decimal digits (1–7 digits), **or `F`** = "Full liberado" (all points unlocked, ignores the level cap).
- `<PAYLOAD>` — one **hex digit per node** (`0`–`9`, `A`–`F` since maxRank ≤ 10 = `A`), giving that node's rank. Nodes are ordered **alphabetically by their internal `id`**, then all **trailing zeros are stripped**. Empty payload = nothing allocated.

**Decode logic (from bundle):** `match(/^BT1-([KPSDM])(F|\d{1,7})-([0-9A-F]*)$/)`; for each position `l`, node = `sortedById(voc.nodes)[l]`, rank = `parseInt(payload[l], 16)` (clamped to the node's maxRank).

**To import a build in-game/sim:** paste the code into **"Carregar de um código"** → click **Carregar**.

### Canonical node order (alphabetical by id) — index = payload position

**Paladin (41):**
`p_aegis, p_aim, p_avatar_light, p_ballistic, p_bastion, p_blessed, p_caldera, p_crusader, p_deadly, p_exec_throw, p_faith, p_grace, p_grenade, p_hawkeye, p_holy_ground, p_leech, p_lightbringer, p_marksman, p_might, p_pace, p_piercing, p_positional, p_power, p_precision, p_precision1, p_precision2, p_precision3, p_rapid, p_relentless, p_reprisal, p_sanctify, p_sanctuary_p, p_scavenger, p_sharpshooter, p_spirit, p_swift, p_tactics, p_vitality, p_volley, p_ward, p_zealot`

**Druid (39):**
`d_avatar_nature, d_bark, d_chain1, d_chain2, d_crit, d_deeproots, d_earth, d_elder, d_evergreen, d_fortune, d_frostbite, d_gift, d_glacier, d_grove, d_guardian_grove, d_hailstorm, d_healing_link, d_herbalist, d_ice, d_ice_ward, d_leech, d_lifebloom, d_lifekeeper, d_lucky, d_mending, d_nature, d_naturebond, d_overgrowth, d_permafrost, d_regen, d_spring, d_stoneskin, d_tactics, d_thorns, d_twin_bursts, d_windfall, d_winterheart, d_worldtree, d_wrath_nature`

### Generator (verified — reproduces the app's codes exactly)
Given a map of `{ node_id: rank }`, this JS produces a valid importable code:
```js
function encodeBuild(letter, level, sortedIds, maxRankById, ranksById){
  const payload = sortedIds
    .map(id => Math.min(Math.max(0, ranksById[id]||0), maxRankById[id]).toString(16))
    .join('').replace(/0+$/,'').toUpperCase();
  return `BT1-${letter}${level}-${payload}`;
}
// e.g. Paladin lvl 200 with only Might rank 2 -> "BT1-P200-0000000000000000002" (verified live)
```
Notes: `letter` ∈ {K,P,S,D,M}; `level` a number or the string `"F"`; `sortedIds` = the alphabetical list above; `maxRankById` from the node tables (10 for smalls, 1 for notables).
