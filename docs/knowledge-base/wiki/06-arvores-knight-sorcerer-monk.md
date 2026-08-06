# Talent trees — Knight, Sorcerer, Monk (node data)

> Source: the game client bundle (`/jogar/assets/index-*.js`), extracted by
> [`scripts/extract_trees.py`](../../../scripts/extract_trees.py) · verified live in the simulator at
> https://baiakidle.com/#/build
> Scraped: 2026-07-25 · Focus: completing the planner so it covers all five vocations
>
> Companion to [`wiki/05`](./05-arvore-de-talentos.md), which holds the Paladin and Druid trees plus
> the **cost model, prerequisite rules and build-code format** — all of which apply unchanged here and
> are not repeated. [`wiki/02`](./02-build-tree.md) is the vocation-agnostic overview.
> The machine-readable copy is
> [`.claude/skills/tibia-idle-build/scripts/nodes.json`](../../../.claude/skills/tibia-idle-build/scripts/nodes.json),
> which now holds **all five vocations** and is what `buildcode.py` reads — **that file is canonical.**

---

## How this was extracted, and why you can trust it

The trees are not on a wiki page. They live in the client bundle as five
`{voc:"<name>",nodes:[…]}` literals, which `scripts/extract_trees.py` locates by code shape (never by
offset or minified name, both of which change on every deploy) and converts to `nodes.json`.

Three independent checks, all passing on 2026-07-25:

| Check | Result |
|---|---|
| Re-extract Paladin + Druid and diff against the hand-built `nodes.json` | **0 semantic differences** across 80 nodes — the extractor reproduces data that was previously verified in-simulator |
| Full-tree cost computed from the extracted nodes vs. the simulator's own "Fechar a árvore inteira" figure | **K 4,745 · S 4,315 · M 4,425** — exact match on all three |
| Generate a Knight code with `buildcode.py`, load it in the simulator, read the code back | `BT1-K200-000000000000000070030000000000000000000005` **round-tripped byte-identically**, and the simulator's own totals panel showed **+18% ataque / +4.5% velocidade de ataque** — exactly what `buildcode.py` predicted |

The third check matters most: it proves the alphabetical-node-order payload assumption holds for a
tree other than the Druid it was originally derived from, so generated K/S/M codes are safe to paste.

### Exact full-tree costs (replaces wiki/02's "~4,300–4,750" range)

| Vocation | Nodes | Full tree |
|---|---:|---:|
| Sorcerer | 40 | **4,315** |
| Druid | 39 | 4,370 |
| Monk | 40 | **4,425** |
| Paladin | 41 | 4,525 |
| Knight | 43 | **4,745** |

[`wiki/02`](./02-build-tree.md) said "sorcerer cheapest; knight most expensive" — **confirmed**, and
every themed-node claim it makes about the Knight, Sorcerer and Monk trees (Fury/Vigor/Plating roots,
Avatar of Steel, Beam Mastery + Momentum, Twin Palms) also checks out. No corrections needed there.

### New effect keys these trees introduce

[`wiki/05`](./05-arvore-de-talentos.md#effect-key-legend-per-rank-stat-notation-from-the-app)'s legend
predates them:

| Key | Meaning | Where |
|---|---|---|
| `mpRegenPct` | +% mana regen (the mana twin of `hpRegenPct`) | Sorcerer *Mind Spring*, Monk *Still Mind* |
| `special:slash` | melee hits also strike targets **adjacent** to the main target, for a % of damage | Knight only |
| `special:battle_instinct` | **+N flat defense per monster in melee range** | Knight only |
| `special:momentum` | % chance on auto-attack to **cut 2s from every spell cooldown** | Sorcerer only |
| `special:dodge` | % chance to take **zero** damage | Monk only |

---

## The trees

### KNIGHT tree (43 nodes) — theme: Fury / Blood / Fortress / Cleave

Build code prefix: `BT1-K200-` · full tree **4745** points

| Tier | Node | Kind | Col | MaxRank | Cost/rank | Requires | Per-rank effect |
|---|---|---|---|---|---|---|---|
| 0 | Fury | small | 1 | 10 | 1 | — | atk +1.5% |
| 0 | Vigor | small | 3 | 10 | 1 | — | HP +1% |
| 0 | Plating | small | 5 | 10 | 1 | — | armor +1 (flat) |
| 1 | Battle Haste | small | 0 | 10 | 1 | Fury | attack speed +1.5% |
| 1 | Sharpened Steel | small | 2 | 10 | 1 | Fury, Vigor | crit chance +0.5% |
| 1 | Toughness | small | 4 | 10 | 1 | Vigor, Plating | HP +1% |
| 1 | Bulwark | small | 6 | 10 | 1 | Plating | def +1 (flat) |
| 2 | Warlord's Edge | small | 0 | 10 | 1 | Battle Haste | atk +1.5% |
| 2 | Brutality | small | 1 | 10 | 1 | Sharpened Steel | crit dmg +2% |
| 2 | Vampiric Blows | small | 3 | 10 | 1 | Vigor, Sharpened Steel | life leech +0.4% |
| 2 | Fire Ward | small | 5 | 10 | 1 | Bulwark, Plating | absorb fire +0.5% |
| 2 | Death Ward | small | 6 | 10 | 1 | Bulwark | absorb death +0.5% |
| 3 | **Combat Mastery** | notable | 1 | 1 | 50 | Warlord's Edge, Brutality | atk +8%, armor +8 (flat) |
| 3 | Second Wind | small | 3 | 10 | 1 | Vampiric Blows | HP regen +0.15% |
| 3 | Resilience | small | 5 | 10 | 1 | Fire Ward, Death Ward | absorb ALL +0.1% |
| 4 | Skull Smash | small | 0 | 10 | 2 | Combat Mastery, Warlord's Edge | physical dmg +1% |
| 4 | Cleave | small | 2 | 10 | 2 | Combat Mastery, Second Wind | atk +2% |
| 4 | **Battle Healing** | notable | 4 | 1 | 100 | Second Wind, Toughness | life leech +4%, HP +5% |
| 4 | Ice Ward | small | 6 | 10 | 2 | Resilience | absorb ice +0.6% |
| 5 | **Cleaving Strikes I** | notable | 0 | 1 | 100 | Skull Smash | special: slash 40 — melee hits also cut targets **adjacent** to the main one for 40% damage |
| 5 | **Berserk Mastery** | notable | 1 | 1 | 100 | Skull Smash, Cleave | atk +6%, crit dmg +10% |
| 5 | Battle Tactics | small | 2 | 10 | 2 | Cleave | special: tactics +1 (+100 AI tactics/rank) |
| 5 | Bloodlust | small | 3 | 10 | 2 | Battle Healing, Second Wind | life leech +0.5% |
| 5 | Guardian | small | 5 | 10 | 2 | Resilience, Battle Healing | def +1.5 (flat) |
| 6 | Rampage | small | 0 | 10 | 2 | Berserk Mastery | attack speed +2% |
| 6 | Cold Precision | small | 2 | 10 | 2 | Berserk Mastery, Bloodlust | crit chance +0.6% |
| 6 | Juggernaut | small | 4 | 10 | 2 | Bloodlust, Guardian | HP +1.2% |
| 6 | Energy Ward | small | 6 | 10 | 2 | Ice Ward, Guardian | absorb energy +0.6% |
| 7 | **Cleaving Strikes II** | notable | 0 | 1 | 150 | Cleaving Strikes I | special: slash +15 — the adjacent cut rises to **55%** |
| 7 | Overpower | small | 1 | 10 | 2 | Rampage, Cold Precision | crit dmg +2.5% |
| 7 | Second Skin | small | 3 | 10 | 2 | Juggernaut, Cold Precision | armor +1.5 (flat) |
| 7 | **Battle Instinct** | notable | 5 | 1 | 150 | Guardian, Juggernaut | special: battle_instinct 6 — **+6 def per monster in melee range** |
| 8 | **Executioner** | notable | 0 | 1 | 150 | Overpower | special: execute 40 — +40% dmg vs monsters below 25% HP |
| 8 | Smite | small | 2 | 10 | 3 | Overpower, Second Skin | physical dmg +1.5% |
| 8 | Deep Vitality | small | 4 | 10 | 3 | Second Skin, Battle Instinct | HP +1.5% |
| 8 | Fortress | small | 6 | 10 | 3 | Energy Ward, Battle Instinct | absorb ALL +0.15% |
| 9 | Warlust | small | 1 | 10 | 3 | Smite, Executioner | atk +2.5% |
| 9 | **Gift of Life** | notable | 3 | 1 | 200 | Deep Vitality | special: gift_of_life — survive a lethal blow, heal 40% HP (60s CD) |
| 9 | Iron Will | small | 5 | 10 | 3 | Fortress, Deep Vitality | def +2 (flat) |
| 10 | **Cleaving Strikes III** | notable | 0 | 1 | 200 | Cleaving Strikes II | special: slash +15 — the adjacent cut rises to **70%** |
| 10 | Carnage | small | 2 | 10 | 3 | Warlust, Gift of Life | crit dmg +3% |
| 10 | Colossus | small | 4 | 10 | 3 | Gift of Life, Iron Will | HP +1.5%, absorb ALL +0.1% |
| 11 | **Avatar of Steel** | notable | 3 | 1 | 300 | Carnage, Colossus | atk +10%, HP +8%, absorb ALL +1% |

---

### SORCERER tree (40 nodes) — theme: Fire / Energy / Death / Beam

Build code prefix: `BT1-S200-` · full tree **4315** points

| Tier | Node | Kind | Col | MaxRank | Cost/rank | Requires | Per-rank effect |
|---|---|---|---|---|---|---|---|
| 0 | Arcane Power | small | 1 | 10 | 1 | — | spell dmg +2% |
| 0 | Arcane Focus | small | 3 | 10 | 1 | — | crit chance +0.5% |
| 0 | Deep Well | small | 5 | 10 | 1 | — | mana +1.5% |
| 1 | Pyromancy | small | 0 | 10 | 1 | Arcane Power | fire dmg +1% |
| 1 | Voltaics | small | 2 | 10 | 1 | Arcane Power, Arcane Focus | energy dmg +1% |
| 1 | Scholar | small | 4 | 10 | 1 | Arcane Focus, Deep Well | exp +1% |
| 1 | Mind Spring | small | 6 | 10 | 1 | Deep Well | mana regen +0.15% |
| 2 | Ignite | small | 1 | 10 | 1 | Pyromancy, Voltaics | fire dmg +1% |
| 2 | Devastation | small | 3 | 10 | 1 | Voltaics, Arcane Focus | crit dmg +2% |
| 2 | Essence Drain | small | 5 | 10 | 1 | Scholar, Mind Spring | mana leech +0.3% |
| 3 | Wildfire | small | 0 | 10 | 1 | Ignite | spell dmg +2% |
| 3 | Conduit | small | 2 | 10 | 1 | Ignite, Devastation | energy dmg +1% |
| 3 | Quickened Casting | small | 4 | 10 | 1 | Devastation, Essence Drain | attack speed +1.5% |
| 3 | Energy Ward | small | 6 | 10 | 1 | Essence Drain, Mind Spring | absorb energy +0.5% |
| 4 | **Focus Mastery** | notable | 1 | 1 | 50 | Wildfire, Conduit | spell dmg +10% |
| 4 | Necromancy | small | 3 | 10 | 2 | Conduit, Quickened Casting | death dmg +1.2% |
| 4 | Mana Barrier | small | 5 | 10 | 2 | Energy Ward, Quickened Casting | HP +1% |
| 5 | **Hell's Core** | notable | 0 | 1 | 100 | Focus Mastery, Wildfire | fire dmg +8%, spell dmg +4% |
| 5 | Overchannel | small | 2 | 10 | 2 | Focus Mastery | spell dmg +2.5% |
| 5 | Soul Harvest | small | 4 | 10 | 2 | Necromancy | life leech +0.4% |
| 5 | Bottomless Well | small | 6 | 10 | 2 | Mana Barrier, Energy Ward | mana +2% |
| 6 | **Chain Arc I** | notable | 0 | 1 | 150 | Hell's Core | special: chain +1 — the **wand** auto-attack jumps to +1 nearby monster (60% dmg) |
| 6 | Scorch | small | 1 | 10 | 2 | Hell's Core, Overchannel | fire dmg +1.2% |
| 6 | **Lord of Destruction** | notable | 3 | 1 | 100 | Overchannel, Soul Harvest | crit chance +5%, crit dmg +25% |
| 6 | Battle Tactics | small | 4 | 10 | 2 | Soul Harvest | special: tactics +1 (+100 AI tactics/rank) |
| 6 | Reaper | small | 5 | 10 | 2 | Soul Harvest, Bottomless Well | death dmg +1.2% |
| 7 | Inferno | small | 0 | 10 | 2 | Scorch | spell dmg +2.5% |
| 7 | Stormcall | small | 2 | 10 | 2 | Lord of Destruction, Scorch | energy dmg +1.2% |
| 7 | Death Chill | small | 4 | 10 | 2 | Reaper, Lord of Destruction | crit dmg +2.5% |
| 7 | Fire Ward | small | 6 | 10 | 2 | Bottomless Well | absorb fire +0.6% |
| 8 | **Rage of the Skies** | notable | 1 | 1 | 150 | Inferno, Stormcall | energy dmg +8%, spell dmg +5% |
| 8 | Archmage | small | 3 | 10 | 3 | Stormcall, Death Chill | spell dmg +3% |
| 8 | Lichform | small | 5 | 10 | 3 | Death Chill, Fire Ward | death dmg +1.5% |
| 9 | **Chain Arc II** | notable | 0 | 1 | 150 | Chain Arc I | special: chain +1 — the arc jumps to another +1 monster |
| 9 | **Beam Mastery** | notable | 2 | 1 | 200 | Rage of the Skies, Archmage | spell dmg +12% |
| 9 | Void Touch | small | 4 | 10 | 3 | Archmage, Lichform | crit chance +0.8% |
| 9 | Nether Ward | small | 6 | 10 | 3 | Lichform | absorb ALL +0.15% |
| 10 | **Momentum** | notable | 3 | 1 | 200 | Beam Mastery, Void Touch | special: momentum 18 — 18% chance on auto-attack to **cut 2s off every spell cooldown** |
| 10 | Cataclysm | small | 5 | 10 | 3 | Void Touch, Nether Ward | spell dmg +3% |
| 11 | **Avatar of Storm** | notable | 4 | 1 | 300 | Momentum, Cataclysm | spell dmg +12%, mana +8%, absorb ALL +1% |

---

### MONK tree (40 nodes) — theme: Fist / Holy / Balance / Twin Palms

Build code prefix: `BT1-M200-` · full tree **4425** points

| Tier | Node | Kind | Col | MaxRank | Cost/rank | Requires | Per-rank effect |
|---|---|---|---|---|---|---|---|
| 0 | Iron Fists | small | 0 | 10 | 1 | — | atk +1.5% |
| 0 | Iron Body | small | 3 | 10 | 1 | — | HP +1% |
| 0 | Inner Focus | small | 6 | 10 | 1 | — | crit chance +0.5% |
| 1 | Flow | small | 1 | 10 | 1 | Iron Fists, Iron Body | attack speed +1.5% |
| 1 | Stone Skin | small | 4 | 10 | 1 | Iron Body | armor +1 (flat) |
| 1 | Chi Drain | small | 5 | 10 | 1 | Inner Focus, Iron Body | life leech +0.4% |
| 2 | Open Palm | small | 0 | 10 | 1 | Flow | physical dmg +1% |
| 2 | Balanced Stance | small | 2 | 10 | 1 | Flow, Stone Skin | def +1 (flat) |
| 2 | Pressure Points | small | 4 | 10 | 1 | Stone Skin, Chi Drain | crit dmg +2% |
| 2 | Serenity | small | 6 | 10 | 1 | Chi Drain | mana +1.5% |
| 3 | Tiger Style | small | 1 | 10 | 1 | Open Palm, Balanced Stance | atk +1.5% |
| 3 | Crane Style | small | 3 | 10 | 1 | Balanced Stance, Pressure Points | HP +1% |
| 3 | Meditation | small | 5 | 10 | 1 | Pressure Points, Serenity | HP regen +0.15% |
| 4 | **Iron Discipline** | notable | 0 | 1 | 50 | Tiger Style | atk +8%, armor +8 (flat) |
| 4 | Swift Strikes | small | 2 | 10 | 2 | Tiger Style, Crane Style | attack speed +2% |
| 4 | Guard | small | 4 | 10 | 2 | Crane Style, Meditation | def +1.5 (flat) |
| 4 | Still Mind | small | 6 | 10 | 2 | Meditation | mana regen +0.15% |
| 5 | Battle Tactics | small | 0 | 10 | 2 | Iron Discipline | special: tactics +1 (+100 AI tactics/rank) |
| 5 | Sacred Fist | small | 1 | 10 | 2 | Iron Discipline, Swift Strikes | holy dmg +1.2% |
| 5 | Iron Lungs | small | 3 | 10 | 2 | Swift Strikes, Guard | HP +1.2% |
| 5 | **Guiding Presence** | notable | 5 | 1 | 100 | Guard, Still Mind | exp +5%, loot +5% |
| 6 | Dragon Fist | small | 0 | 10 | 2 | Sacred Fist | physical dmg +1.2% |
| 6 | Flurry | small | 2 | 10 | 2 | Sacred Fist, Iron Lungs | crit chance +0.6% |
| 6 | Tranquility Ward | small | 4 | 10 | 2 | Iron Lungs, Guiding Presence | absorb ALL +0.1% |
| 6 | Soul Flow | small | 6 | 10 | 2 | Guiding Presence, Still Mind | mana leech +0.3% |
| 7 | **Twin Palms I** | notable | 0 | 1 | 100 | Dragon Fist | special: precision 5 — 5% chance of a full **second** strike |
| 7 | **Grand Slam** | notable | 1 | 1 | 100 | Dragon Fist, Flurry | atk +6%, crit dmg +12% |
| 7 | Inner Peace | small | 3 | 10 | 2 | Flurry, Tranquility Ward | HP regen +0.2% |
| 7 | Spirit Guard | small | 5 | 10 | 2 | Tranquility Ward, Soul Flow | absorb holy +0.6%, absorb death +0.6% |
| 8 | Hundred Fists | small | 0 | 10 | 3 | Grand Slam | attack speed +2.5% |
| 8 | Ascendant | small | 2 | 10 | 3 | Grand Slam, Inner Peace | atk +2.5% |
| 8 | **Sanctuary** | notable | 4 | 1 | 150 | Inner Peace, Spirit Guard | special: dodge 10 — **10% chance to take zero damage** |
| 8 | Zenith | small | 6 | 10 | 3 | Spirit Guard | absorb ALL +0.15% |
| 9 | **Spiritual Outburst** | notable | 1 | 1 | 200 | Hundred Fists, Ascendant | atk +6%, holy dmg +6% |
| 9 | Harmony | small | 3 | 10 | 3 | Ascendant, Sanctuary | crit dmg +3% |
| 9 | Transcendence | small | 5 | 10 | 3 | Sanctuary, Zenith | HP +1.5% |
| 10 | **Twin Palms II** | notable | 0 | 1 | 200 | Twin Palms I | special: precision +5 — second-strike chance rises to **10%** |
| 10 | **Ascetic** | notable | 2 | 1 | 200 | Spiritual Outburst, Harmony | atk +8%, HP +8% |
| 10 | Enlightened | small | 4 | 10 | 3 | Harmony, Transcendence | crit chance +0.8% |
| 11 | **Avatar of Balance** | notable | 3 | 1 | 300 | Ascetic, Enlightened | atk +10%, HP +8%, absorb ALL +1% |

---

## Notes for my Druid + Paladin party

These three trees are not for characters I run today (the party is a Druid and a Paladin — see
[`party.md`](../party.md)). What they change is the **party plan** — the party currently has no tank, and this is the
first data that says what a third character would actually contribute.

### The Monk is a party-wide economy node, and that is the headline

**Guiding Presence** (notable, 100 points, tier 5) gives **exp +5% and loot +5%** — and its in-game
description is *"Sua presença guia o grupo à prosperidade"* ("your presence guides the **group** to
prosperity"). No other tree in the game has an exp/loot notable at all; the closest equivalents are
cost-1 smalls (*Scavenger*, *Fortune*, *Scholar*, *Herbalist*) worth +1%/rank to their own character.

> **⚠️ Unverified and worth a real test.** If that +5%/+5% applies to the **whole party**, a Monk is
> worth more to the account than its own damage, and 100 points is a trivial price. If it is
> self-only, it is an ordinary notable. The wording implies party-wide; the wording is not proof, and
> [in-game testing beats the docs](./04-vocacoes.md) in this project every time. **Test:** park a Monk
> in the party, allocate only *Guiding Presence*, and compare Hunt Analyzer XP/h before and after on
> the same hunt. Until that runs, do not plan the party around it.

Monk also has the best defensive notable in the game for the price: **Sanctuary** (150 points,
**10% chance to take zero damage**), which stacks *multiplicatively* on top of the 10% tank role
reduction from [`wiki/04`](./04-vocacoes.md). And it is the only tree besides the Paladin's with
**holy** damage nodes (*Sacred Fist*, *Spiritual Outburst*), so a Monk shares the Paladin's holy
investment instead of splitting the party across a sixth element.

### Sorcerer Momentum is the strongest single mechanic in any of the five trees

**Momentum** (200 points, tier 10): *18% chance on auto-attack to cut 2s from every spell cooldown*.
From [`wiki/07`](./07-magias.md#cooldowns), the **attack group cooldown is 2s** — so a proc doesn't
shorten the next cast, it **erases the wait entirely**. On a caster whose auto-attacks are frequent,
this is an effective attack-speed multiplier on the whole spell rotation, not a 18%-of-something
trickle. It sits behind *Beam Mastery* (200) so the pair is a 400-point commitment plus the chain to
reach it — late, but it is the one signature mechanic that looks under- rather than over-priced.

Second note: **Lord of Destruction** (100 points, tier 6) gives **crit chance +5%, crit dmg +25%** —
by far the largest crit notable anywhere in the five trees, at the cheapest tier any of them appear.
Compare the Paladin's *Sharpshooter* (100 points, +3% / +15%). Any crit-weighted comparison across
vocations should use these two side by side.

> **⚠️ Carries the open crit problem.** Per [`docs/roadmap/`](../../roadmap/) gap #2, the bonuses panel's
> crit number disagrees with the **3.19%** crit rate measured on the wire. Rating *Lord of
> Destruction* against *Sharpshooter* by their printed numbers inherits that unknown; the ranking
> between them is probably safe, the absolute value of either is not.

### Elements are locked per vocation by the tree, not just by spell words

[`wiki/07`](./07-magias.md#a-spells-element-comes-from-its-words) shows a spell's element comes from
its incantation. The trees then hard-restrict which of those a character can *boost*:

| Vocation | Elements with damage nodes in-tree |
|---|---|
| Knight | physical only |
| Sorcerer | fire, energy, death |
| Druid | ice, earth |
| Paladin | holy, physical |
| Monk | physical, holy |

So a Sorcerer cannot buy ice damage with talent points no matter how deep it goes, and a Knight has
exactly one damage element to invest in. **When picking hunts by monster resistance
([`data/monsters.json`](../../../data/monsters.json), [`wiki/10`](./10-hunts-e-monstros.md)), the vocation's
tree elements are the hard constraint** — gear and imbuements are the only way to reach outside them.

### The Knight is the most expensive tree and has no mana support at all

At **4,745 points** it is the costliest of the five, and 43 nodes is the most. More telling: the
Knight tree contains **zero `manaPct`, `manaLeech` or `mpRegenPct` nodes** — the only tree with none.
A Knight already gets the game's worst mana pool (5/level, [`wiki/04`](./04-vocacoes.md)), and
[`wiki/07`](./07-magias.md) establishes that **every vocation's rotation spends mana**. Nothing in the
tree helps. A Knight's spell rotation is therefore mana-capped by design, and its points belong in
`atkPct` / crit / leech, with sustain bought from gear and potions instead.

Its cheap standout is **Battle Healing** (100 points, tier 4): **life leech +4% and HP +5%** in one
notable, reachable early. It is the only notable in any tree that pairs leech with max HP, and the
largest single block of `lifeLeech` available for talent points anywhere — worth ~10 ranks of a
cost-1 leech small (55 points) plus the HP on top. The Druid's *Blessing of the Grove* (50 points,
HP +6% / spell heal +6%) is still the better raw HP-per-point buy; Battle Healing wins where the
sustain has to come from damage dealt rather than from casting.

### Two more name-collision traps

[`wiki/05`](./05-arvore-de-talentos.md#reading-the-trees) already warns that *Wrath of Nature* is both
a Druid spell and a Druid notable. Two more, both in the Knight tree:

- **`k_cleave` "Cleave"** is a cost-2 small worth `atk +2%`. **"Cleaving Strikes I/II/III"** are the
  100/150/200-point adjacent-damage notables. Different nodes, unrelated effects, adjacent names.
- **Hell's Core**, **Rage of the Skies** (Sorcerer) and **Cleaving Strikes** are named after spells
  the vocation casts, but the nodes are passive `%` bonuses — taking the node does **not** grant the
  spell, and the spell works without the node.

### What this unblocks

[`docs/roadmap/`](../../roadmap/) gap #1 is closed: `nodes.json` now carries all five vocations, so
`buildcode.py` plans, validates and generates codes for any of them, and the
[`tibia-idle-build`](../../../.claude/skills/tibia-idle-build/SKILL.md) skill no longer has a two-vocation
ceiling. Re-run `python3 scripts/extract_trees.py` after any deploy;
`--check` diffs against the committed copy without writing.
