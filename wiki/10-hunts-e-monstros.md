# Hunt catalog & monster resistance table

> Source: the game client bundle (`/jogar/assets/index-<hash>.js`), extracted 2026-07-24,
> plus the public `adminConfig.monsterMult` endpoint for live stat multipliers.
> Regenerate: `python3 scripts/extract_catalog.py && python3 scripts/fetch_server_config.py`.
> Rank with `python3 scripts/rank_hunts.py --level <lvl>`.
> Read-only: public static assets and unauthenticated config queries only. No token was used and
> no authenticated call was replayed.

**There are two bundles, versioned independently** — `/jogar/assets/index-*.js` (the game) and
`/assets/index-*.js` (the site + wiki). Both embed the catalog and it is **byte-identical** between
them (verified 2026-07-24); the extractor prefers the game bundle.

This closes roadmap item 4. **The wiki scrape turned out to be unnecessary** — the entire hunt list
and the full monster table (including resistances) ship inside the client bundle, which is a primary
source rather than a hand-written page. `lista-de-hunts` / `fases` can be dropped from the backlog.

Data files:

| File | Contents |
|---|---|
| [`data/hunts.json`](../data/hunts.json) | 60 hunts |
| [`data/monsters.json`](../data/monsters.json) | 276 monsters: hp, exp, armor, resistances, abilities, loot |
| [`data/items.json`](../data/items.json) | 195 items with gold values (used for profit estimates) |
| [`data/resist-table-conflicts.json`](../data/resist-table-conflicts.json) | the 60 immunity conflicts described below |

---

## How the data is stored

The bundle carries **two** monster tables and merges them shallowly:

```js
monsters[key] = { ...BASE[key], ...OVERRIDE[BASE[key].name.toLowerCase()] }
```

`BASE` is keyed by monster key, `OVERRIDE` by lowercased display name. **`OVERRIDE` wins on every key
it defines**, and it defines an entry for all 276 monsters. It is also the more complete table — only
2 of its entries lack resistances, against 106 in `BASE`. The extractor reproduces this merge exactly.

### ⚙️ The bundle stores BASE stats — the server scales them

`adminConfig.monsterMult` (public, no auth) returns the live multipliers, and they are **not 1.0**:

| Kind | HP | Atk | Def | Exp |
|---|---:|---:|---:|---:|
| **monster** | **200%** | **200%** | 150% | 100% |
| boss | 150% | 200% | 300% | 100% |
| stageBoss | 300% | 200% | 300% | **200%** |

So every regular monster on the live server has **double the HP and double the damage output** of the
number stored in `data/monsters.json`, while exp is unscaled. `rank_hunts.py` applies this
automatically from `data/server-config.json`.

Because the multiplier is uniform across regular monsters it **reorders nothing** — all rankings below
are unchanged by it. What it changes is the absolute scale, and therefore which *regime* you are in:
effective HP is 2× what the raw catalog suggests, so you are damage-capped more often than the raw
numbers imply. Two consequences worth noting:

- **Bosses take relatively less HP scaling than regular monsters** (150% vs 200%) but 3× defence.
- **Stage bosses give double exp** — the only entity in the game with an exp multiplier.

### Resistance sign convention

**Positive = % damage reduced · negative = % extra damage taken · absent key = neutral (0).**
Damage multiplier is `1 - resist/100`.

Confirmed against monsters whose Tibia behaviour is known: dragons are `ice:-10` / `earth:80`
(weak to ice, resistant to earth), undead dragon is `holy:-25` / `ice:90`, demon is `holy:-12` /
`ice:-12`. All match.

### ⚠️ The immunity conflict — 60 monsters

**Status: probable, not proven.** In-game bestiary evidence (2026-07-24) supports `OVERRIDE`. See
the verification below.

The two tables disagree on exactly one thing, and always in the same direction: **`BASE` records a
100% immunity that `OVERRIDE` drops.** Note the shape of the diff — `OVERRIDE` does not reduce the
value, it **omits the key entirely**, and an absent key means neutral (0). Examples:

| Monster | `BASE` | `OVERRIDE` | Resolves to |
|---|---|---|---|
| `glooth_bandit` | earth 100 | *(no earth key)* | 0% |
| `giant_spider` | earth 100 | *(no earth key)* | 0% |
| `wyrm` | energy 100 | *(no energy key)* | 0% |
| `dragon` / `dragon_lord` | fire 100 | *(no fire key)* | 0% |
| `burster_spectre` | physical 100 | *(no physical key)* | 0% |
| `brokul` | earth + fire + ice 100 | *(keys absent)* | 0% |

Since `OVERRIDE` wins, **the client treats none of these monsters as immune**, and this catalog
follows the client.

#### ✅ Verified against the in-game bestiary (2026-07-24)

The bestiary and bosstiary panels display resistances and **make no network requests while browsing**
— so they render from the bundle, not from the server. They show the conflicted elements as **0%**
on `glooth_bandit`, `giant_spider`, `wyrm`, `dragon`, `dragon_lord` and `burster_spectre`.
(`brokul` has no bestiary entry; it is a boss.)

That observation is only meaningful once the **display convention** is pinned down, because two
conventions read the same `0%` in opposite ways: raw stored values (`0` = neutral ⇒ `OVERRIDE`), or
an offset from 100 (`0` = stored 100 ⇒ `BASE`, immunity live and being displayed). Disambiguated
with two monsters whose values **both tables agree on**:

| Check | Stored | Raw predicts | Offset predicts | Observed |
|---|---:|---:|---:|---|
| `wyrm` earth | 75 | +75% | −25% | **+75%** |
| `dragon` ice | −10 | −10% | +10% | **−10%** |

Both land on raw, and the sign test is decisive — the UI does render negatives, and renders one for
exactly the element the table calls a weakness. **The bestiary displays raw stored values in this
document's convention, and therefore renders `OVERRIDE`.**

#### What is still open

The client resolves the conflict to neutral on both the merge path and the display path. What this
does *not* establish is what the **server** loads — combat is server-authoritative and the client
contains no damage formula (see [`wiki/09`](./09-api-e-combat-log.md)).

The only surviving scenario in which the immunities are live is: **the server loads `BASE` while the
client displays `OVERRIDE`** — i.e. the game shows `0%` earth on Glooth Bandit while silently
applying total immunity. Possible, but it requires the game to display actively wrong information on
this party's main hunt.

- Affected monsters include `glooth_bandit` (the current home hunt) and `giant_spider`.
- If the server does run `BASE`, earth gets worse than ranked below — **the headline ice-over-earth
  call does not flip either way.** Earth's real problem on the good hunts is undisputed: `wyrm`
  earth 75, `dragon`/`dragon_lord` earth 80 are in `OVERRIDE` and not in conflict.
- What is actually at stake is narrow: whether earth does **zero** on Glooth Bandit, or normal damage.

**Remaining confirmation:** one earth-element hit on a Glooth Bandit in the combat log — nonzero
damage confirms `OVERRIDE`. This comes for free from the first captured hunt (roadmap item 2) and no
longer justifies building capture tooling on its own.

---

## Verdicts for this party

Party: **Finório** (Royal Paladin, lvl 173 — physical + holy) and **Finéco**
(Elder Druid, lvl 154 — ice or earth). The limiting level for hunt gating is **154**.

Damage mix assumed for ranking: **25% physical, 25% holy, 50% druid element**
(a flag in `rank_hunts.py`; the conclusions are not sensitive to it).

### 1. Druid element: **ICE**, decisively

Averaged over all 23 reachable hunts, ice gives a party damage multiplier of **0.971 vs earth's
0.881** — about **10% more total party damage**, before considering that earth's failures are
concentrated on the best hunts:

| Hunt | ice | earth |
|---|---:|---:|
| Dragon Lair | **1.05** | 0.20 |
| Wyrm | **1.01** | 0.25 |
| Werehyaena | **1.12** | 0.60 |
| Werebadge | **1.00** | 0.74 |
| Asuras | **0.98** | 0.84 |

Ice wins 14 hunts, earth wins 6, 2 tie — and earth's wins are all small (≤0.05). Earth is heavily
resisted by dragons, wyrms and hyaenas; nothing reachable is meaningfully weak to it.
**Lock the druid into ice.**

### 2. Best hunts

`xp/ehp` = exp per *effective* HP (HP adjusted by how much your elements are resisted) — the metric
when **your damage** is the bottleneck. `xp/h cap` and `gp/h cap` are the spawn-rate ceilings — the
metric when you kill faster than the hunt respawns. On hunts far below your level you are always
spawn-capped, which is why low-level hunts look good on `xp/ehp` and terrible on the ceiling.

HP figures are **live** (base × 2.0 from `monsterMult`).

| Rank | Hunt | Lvl | mult | live HP | xp/ehp | xp/h cap | gp/h cap | Verdict |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 1 | **Asuras** | 150 | 0.98 | 6,333 | 0.552 | 5,863,636 | 813,131 | **Best all-round.** Top-3 on every metric, near-neutral resists |
| 2 | **Dark Torturer** | 150 | 0.90 | 11,567 | 0.314 | 6,627,273 | 1,032,531 | Highest ceilings, but 11.5k HP per mob — only if your DPS can reach them |
| 3 | **Grim Reaper** | 130 | 0.82 | 4,167 | 0.560 | 4,636,364 | 225,286 | Best pure XP density; poor gold, resists physical hard (0.62) |
| 4 | **Werehyaena** | 140 | 1.12 | 5,200 | 0.476 | 3,600,000 | 583,812 | Best multiplier of any reachable hunt — takes +20% from ice |
| 5 | **Wyrm** | 130 | 1.01 | 4,525 | 0.453 | 3,313,636 | 373,889 | Solid neutral filler |
| — | Glooth Bandit | 60 | 0.93 | 5,000 | 0.361 | 3,190,909 | 583,197 | *Current hunt* — respectable gold, but Asuras beats it on both axes |

**Recommendation: move to Asuras (`asura-lair`, lvl 150).** Against the current Glooth Bandit hunt it
is roughly **+84% XP ceiling and +39% gold ceiling**, with a better damage multiplier (0.98 vs 0.93).
Dark Torturer has the higher ceiling but 1.8× the HP per mob; take it once XP/h at Asuras stops
climbing with gear.

### 3. Protect imbuement: **Protect Physical**, then Protect Death

Share of monster damage by element, averaged across the 23 reachable hunts:

| Element | Share |
|---|---:|
| **physical** | **42.0%** |
| **death** | **19.9%** |
| earth | 14.0% |
| fire | 8.6% |
| energy | 5.3% |
| ice | 1.4% |

Physical is the single biggest source almost everywhere. **Death is the one to run if you commit to
the top XP hunts specifically** — Grim Reaper is 83% death, Werebadge 82%, Werehyaena 71%,
Asuras 63%. So: *Protect Physical* as the general-purpose choice, *Protect Death* if you settle on
Asuras / Grim Reaper as the home hunt.

### 4. Paladin elemental damage imbuement

The weapon takes one element. Per hunt, the best available choice (multipliers ≥1.00 mean the
monsters take extra):

| Hunt | phys | holy | ice | earth | fire | energy | death | Best imbue |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Asuras | 1.00 | 0.83 | 1.03 | 0.77 | 0.83 | 1.02 | 0.95 | **energy** (1.02) — or leave physical |
| Dark Torturer | 1.00 | 1.18 | 0.70 | 0.70 | 1.00 | 0.83 | 0.97 | **holy** (1.18) |
| Grim Reaper | 0.62 | 1.12 | 0.78 | 0.87 | 1.06 | 1.06 | 0.73 | **holy** (1.12) |
| Werehyaena | 1.00 | 1.10 | 1.20 | 0.60 | 0.62 | 1.00 | 1.02 | **holy** (1.10) |
| Wyrm | 1.00 | 1.00 | 1.02 | 0.25 | 0.75 | 1.00 | 1.02 | neutral — skip |
| Glooth Bandit | 0.88 | 1.02 | 0.90 | 1.00 | 1.02 | 0.78 | 0.82 | **fire/holy** (1.02) |

**Holy is already the paladin's second school and it is the best or tied-best elemental option on
4 of 6 shortlisted hunts** — including both level-150 targets. Skew the build toward holy rather than
buying an off-element imbuement. Note Grim Reaper resists physical at 0.62, so the paladin's
spear damage is nearly halved there; it is a druid-carried hunt.

> Not modelled: the paladin talent `p_ballistic` (**Ballistic Mastery**, ignores 20% of monster
> elemental resistance) is **not** in the current build, so no pierce is applied above. If it were
> taken, every resisted element above improves and the high-resist hunts get relatively better.

---

## Is there a richer API for this data? No.

`characters.list` was far richer than UI scraping, so the same was worth checking here. The full
tRPC surface was re-enumerated from the **game** bundle's call sites — **14 routers, ~80 procedures**
(listed in [`wiki/09`](./09-api-e-combat-log.md)). There is **no hunt, monster, or bestiary router**,
and no procedure returns monster stats. This is now a confirmed dead end, not an assumption.

The reason is structural: hunt and monster definitions are *static content* compiled into the client,
while combat is resolved server-side from the same definitions. There is nothing per-account to
serve, so no endpoint exists.

What the API *did* add is the tuning layer on top of the static data:

| Endpoint | Auth | Adds |
|---|---|---|
| `adminConfig.monsterMult` | none | **The 2× HP / 2× atk multipliers above** — without it every HP number is half the truth |
| `adminConfig.events` | none | Live global events (an active *Bonus Skill* +25% skill event was running at extraction) |
| `market.config` / `auction.config` | none | Trading is currently `enabled: false`, so item price discovery is unavailable |
| `boss.activeFor` | **token** | Boss availability/timers — still the open gap for Legendary/Mythical sourcing |

Refresh the unauthenticated ones with `scripts/fetch_server_config.py` → `data/server-config.json`.

## Caveats

- **Client data, server truth.** These are the numbers the client ships for display. Combat resolves
  server-side and the damage formula is not in the bundle. The immunity conflict above is the known
  discrepancy; there may be others.
- **Gold estimates are partial.** Only 195 items carry a value in the client, so loot the client
  cannot price is excluded — gold figures are a floor, and hunts dropping many exotic items are
  understated. `rank_hunts.py` tracks per-hunt pricing coverage.
- **Ceilings are ceilings.** `xp/h cap` assumes one kill per `spawnMs` with zero downtime, no travel,
  no deaths, no supply runs. Real throughput is lower; the *ratios* between hunts are the usable part.
- **Bosses are listed, not modelled.** 42 of 60 hunts carry a `bossKey`; boss stats are in
  `data/monsters.json` but drop rates and spawn conditions are not in the bundle. Legendary/Mythical
  drop sourcing — the original goal — still needs `boss.activeFor` from the tRPC API.

---

## Hunt table — all 60

`minLevel` is the gate. `spawnMs` is the respawn interval → the throughput ceiling is `3600000/spawnMs` kills/h.

| Hunt | id | minLvl | Monsters | maxAlive | spawnMs | kills/h cap | Boss |
|---|---|---:|---|---:|---:|---:|---|
| Troll Cave | `troll-cave` | 1 | `troll`, `swamp_troll` | 4 | 2200 | 1636 | — |
| Elf | `elf-lair` | 8 | `elf`, `elf_scout`, `elf_arcanist` | 4 | 2200 | 1636 | `elf_scout` |
| Amazon | `amazon-camp` | 9 | `amazon`, `valkyrie` | 4 | 2200 | 1636 | — |
| Minotaur | `minotaur` | 10 | `minotaur_archer`, `minotaur`, `minotaur_guard`, `minotaur_mage` | 4 | 2200 | 1636 | — |
| Kongra | `kongra` | 10 | `kongra`, `merlkin`, `sibang` | 4 | 2200 | 1636 | — |
| Cyclopolis | `cyclopolis` | 15 | `cyclops` | 4 | 2800 | 1285 | — |
| Corym Skirmisher | `corym-cave` | 30 | `corym_vanguard`, `corym_charlatan`, `corym_skirmisher` | 4 | 2200 | 1636 | — |
| Stone Refiner | `refiner-cave` | 30 | `stonerefiner` | 4 | 2200 | 1636 | — |
| Giant Spider | `giant-spider` | 50 | `giant_spider`, `tarantula`, `spider` | 4 | 2200 | 1636 | — |
| Crawler | `crawler-cave` | 50 | `insectoid_worker`, `crawler`, `swarmer` | 4 | 2200 | 1636 | `crawler` |
| Glooth Bandit | `glooth-cave` | 60 | `glooth_brigand`, `glooth_bandit` | 4 | 2200 | 1636 | — |
| Hero | `hero-cave` | 60 | `hero`, `renegade_knight`, `vicious_squire` | 4 | 2200 | 1636 | `hero` |
| Cult | `cult-cave` | 80 | `cult_believer`, `cult_enforcer`, `vile_grandmaster` | 4 | 2200 | 1636 | — |
| Dragon Lair | `dragon-lair` | 80 | `dragon`, `dragon_lord` | 3 | 3600 | 1000 | `dragon` |
| Werebadge | `werebadge-cave` | 90 | `werewolf`, `werefox`, `wereboar`, `werebear`, `werebadger` | 4 | 2200 | 1636 | `wereboar` |
| Hydra | `hydra-cave` | 100 | `bog_raider`, `hydra` | 4 | 2200 | 1636 | — |
| Behemoth | `behemoth-cave` | 100 | `glooth_anemone`, `behemoth`, `drillworm`, `devourer` | 4 | 2200 | 1636 | `behemoth` |
| Orclops | `orclops-cave` | 100 | `orclops_doomhauler`, `orclops_ravager` | 4 | 2200 | 1636 | `orclops_doomhauler` |
| Grim Reaper | `grimreaper-cave` | 130 | `banshee`, `grim_reaper`, `spectre` | 4 | 2200 | 1636 | `grim_reaper` |
| Wyrm | `wyrm-cave` | 130 | `elder_wyrm`, `wyrm` | 4 | 2200 | 1636 | — |
| Werehyaena | `werehyaena-cave` | 140 | `werehyaena`, `werehyaena_shaman` | 4 | 2200 | 1636 | `werehyaena` |
| Asuras | `asura-lair` | 150 | `hellspawn`, `dawnfire_asura`, `midnight_asura` | 4 | 2200 | 1636 | `dawnfire_asura` |
| Dark Torturer | `darktorturer-cave` | 150 | `dark_torturer`, `lost_soul`, `betrayed_wraith` | 4 | 2200 | 1636 | `dark_torturer` |
| Wereliones | `wereliones-cave` | 170 | `werelion`, `werelioness`, `white_lion` | 4 | 2200 | 1636 | `werelioness` |
| Draken | `draken-lair` | 180 | `draken_spellweaver`, `draken_warmaster` | 4 | 2200 | 1636 | `draken_warmaster` |
| Mitmah Seer | `mitmah-cave` | 180 | `mitmah_scout`, `mitmah_seer`, `iks_yapunac` | 4 | 2200 | 1636 | `iks_yapunac` |
| Cobras | `cobra-cave` | 190 | `cobra_vizier`, `cobra_assassin`, `cobra_scout` | 4 | 2200 | 1636 | — |
| Undead Dragon | `undeadragon-lair` | 200 | `undead_dragon` | 4 | 2200 | 1636 | `undead_dragon` |
| Cliff Strider | `cliffstrider-cave` | 200 | `orewalker`, `minion_of_versperoth`, `lost_berserker`, `ironblight`, `cliff_strider` | 4 | 2200 | 1636 | `cliff_strider` |
| Hideous Fungus | `hideous-fungus` | 200 | `armadile`, `hideous_fungus`, `humongous_fungus`, `stone_devourer` | 4 | 2200 | 1636 | `hideous_fungus` |
| Magma Crawler | `magmacrawler-cave` | 200 | `weeper`, `magma_crawler`, `lava_golem`, `lost_berserker` | 4 | 2200 | 1636 | `magma_crawler` |
| Dread Intruder | `dreadintruder-cave` | 200 | `sparkion`, `dread_intruder`, `breach_brood` | 4 | 2200 | 1636 | `dread_intruder` |
| Falcon | `falcon` | 210 | `falcon_paladin`, `falcon_knight` | 4 | 2200 | 1636 | — |
| Vexclaw | `vexclaw-lair` | 210 | `vexclaw`, `grimeleech`, `dark_torturer` | 4 | 2200 | 1636 | `vexclaw` |
| Grimeleech | `grimeleech-cave` | 220 | `plaguesmith`, `grimeleech`, `defiler` | 4 | 2200 | 1636 | — |
| Choking Fear | `choking-cave` | 240 | `choking_fear`, `retching_horror` | 4 | 2200 | 1636 | — |
| Crazed Elf's | `crazed-cave` | 240 | `crazed_summer_rearguard`, `crazed_summer_vanguard`, `crazed_winter_rearguard`, `crazed_winter_vanguard` | 4 | 2200 | 1636 | — |
| Guzzlemaw | `guzzlemaw-cave` | 250 | `guzzlemaw`, `frazzlemaw`, `silencer` | 4 | 2200 | 1636 | — |
| Raubritter | `raubritter-lair` | 250 | `raubritter_chastener`, `raubritter_marksman`, `raubritter_skirmisher` | 4 | 2200 | 1636 | `raubritter_skirmisher` |
| Catacomb | `catacomb-cave` | 250 | `demon`, `grim_reaper`, `destroyer`, `hellspawn` | 4 | 2200 | 1636 | `demon` |
| Prison | `prison-cave` | 250 | `plaguesmith`, `demon_outcast`, `dark_torturer`, `blightwalker` | 4 | 2200 | 1636 | `demon_outcast` |
| Lion Knight | `lionknight-cave` | 270 | `usurper_knight`, `usurper_warlock`, `usurper_archer` | 4 | 2200 | 1636 | `usurper_knight` |
| Mega Dragon | `megadragon-cave` | 290 | `dragolisk`, `mega_dragon`, `wardragon` | 4 | 2200 | 1636 | `mega_dragon` |
| Naga Lair | `naga-lair` | 300 | `naga_archer`, `naga_warrior`, `makara` | 4 | 2200 | 1636 | `naga_warrior` |
| True Azura | `trueazura-cave` | 300 | `true_dawnfire_asura`, `true_frost_flower_asura`, `true_midnight_asura` | 4 | 2200 | 1636 | `true_dawnfire_asura` |
| Freakish Lost Soul | `freakishlostsoul-cave` | 300 | `freakish_lost_soul`, `mean_lost_soul`, `flimsy_lost_soul` | 4 | 2200 | 1636 | `mean_lost_soul` |
| Bulltaur | `bulltaur-cave` | 350 | `bulltaur_alchemist`, `bulltaur_brute`, `bulltaur_forgepriest` | 4 | 2200 | 1636 | `bulltaur_brute` |
| Gazer | `gazer-lair` | 350 | `gazer_spectre`, `ripper_spectre`, `burster_spectre` | 4 | 2200 | 1636 | `ripper_spectre` |
| Bashmu | `bashmu-cave` | 350 | `bashmu`, `juvenile_bashmu` | 4 | 2200 | 1636 | `bashmu` |
| Inferniarch | `inferniarch-lair` | 450 | `broodrider_inferniarch`, `gorger_inferniarch`, `sineater_inferniarch` | 4 | 2200 | 1636 | `gorger_inferniarch` |
| girtablilu warrior | `girtablilu-cave` | 460 | `girtablilu_warrior`, `venerable_girtablilu` | 4 | 2200 | 1636 | `girtablilu_warrior` |
| Livraria ICE | `livrariaice-cave` | 500 | `animated_feather`, `squid_warden`, `icecold_book` | 4 | 2200 | 1636 | `icecold_book` |
| Livraria FIRE | `livrariafire-cave` | 500 | `ink_blob`, `burning_book`, `guardian_of_tales`, `rage_squid` | 4 | 2200 | 1636 | `burning_book` |
| Livraria EARTH | `livrariaearth-cave` | 500 | `biting_book`, `cursed_book`, `ink_blob` | 4 | 2200 | 1636 | `cursed_book` |
| Livraria ENERGY | `livraria-cave` | 500 | `brain_squid`, `energetic_book`, `knowledge_elemental` | 4 | 2200 | 1636 | `energetic_book` |
| Quara Raider | `quararaider-lair` | 600 | `quara_looter`, `quara_plunderer`, `quara_raider` | 4 | 2200 | 1636 | `quara_raider` |
| Norcferatu Nightweaver | `norcferatu-cave` | 600 | `gloom_maw`, `norcferatu_heartless`, `norcferatu_nightweaver`, `orclops_bloodbreaker` | 4 | 2200 | 1636 | `orclops_bloodbreaker` |
| Lavafungos | `lavafungos-cave` | 610 | `lavafungus`, `lavaworm`, `streaked_devourer` | 4 | 2200 | 1636 | `lavafungus` |
| Afflicted Strider | `afflictedstrider-cave` | 610 | `afflicted_strider`, `eyeless_devourer`, `blemished_spawn` | 4 | 2200 | 1636 | `afflicted_strider` |
| Varnished Diremaw | `varnisheddiremaw-cave` | 610 | `cave_chimera`, `varnished_diremaw`, `tremendous_tyrant` | 4 | 2200 | 1636 | `varnished_diremaw` |

## Monster table — the 61 monsters in reachable hunts (≤ lvl 154)

Resist values as stored: **positive = % damage reduced, negative = % extra damage taken, blank = neutral**. Full table for all 276 monsters in [`data/monsters.json`](../data/monsters.json).

| Monster | HP | Exp | Armor | phys | holy | ice | eart | fire | ener | deat | Deals |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Amazon <br>`amazon` | 110 | 60 | 10 | -5 | 0 | 0 | 0 | 0 | 0 | -5 | physical 100% |
| Banshee <br>`banshee` | 1000 | 900 | 25 | 0 | -25 | 0 |  |  | 0 |  | death 100% |
| Behemoth <br>`behemoth` | 4000 | 2500 | 50 | 10 | 30 | -10 | 80 | 30 | 10 | -5 | physical 100% |
| Betrayed Wraith <br>`betrayed_wraith` | 4200 | 3500 | 42 | 0 | -20 | 50 |  |  | 10 |  | — |
| Bog Raider <br>`bog_raider` | 1300 | 800 | 20 | -5 | -5 | -5 | 30 | 85 | -10 | 5 | earth 72%, death 28% |
| Corym Charlatan <br>`corym_charlatan` | 250 | 150 | 17 | 0 | -5 | 0 | 25 | 0 | 25 | 15 | — |
| Corym Skirmisher <br>`corym_skirmisher` | 450 | 260 | 25 | 0 | -5 | 0 | 25 | 0 | 15 | 20 | physical 100% |
| Corym Vanguard <br>`corym_vanguard` | 700 | 490 | 29 | 0 | 0 | 10 | 0 | 0 | 20 | 0 | death 52%, physical 48% |
| Crawler <br>`crawler` | 1450 | 1000 | 38 | 0 | -5 | -7 |  | -8 | 0 | 5 | earth 100% |
| Cult Believer <br>`cult_believer` | 975 | 850 | 30 | 0 | 10 | 10 | 10 | 10 | 10 | 0 | — |
| Cult Enforcer <br>`cult_enforcer` | 1150 | 1000 | 30 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | — |
| Cyclops <br>`cyclops` | 260 | 150 | 17 | 0 | 20 | 0 | -10 | 0 | 25 | -10 | — |
| Dark Torturer <br>`dark_torturer` | 7350 | 4650 | 45 | 0 | -10 | -10 | 90 |  | 30 | 10 | physical 100% |
| Dawnfire Asura <br>`dawnfire_asura` | 2900 | 4100 | 48 | -10 | -10 | -10 | 0 |  | -5 | 20 | death 77%, fire 23% |
| Devourer <br>`devourer` | 1900 | 1755 | 45 | 0 | 0 | 15 |  | 0 | -5 | 10 | earth 68%, death 20%, physical 12% |
| Dragon <br>`dragon` | 1000 | 700 | 25 | 0 | 0 | -10 | 80 |  | 20 | 0 | fire 100% |
| Dragon Lord <br>`dragon_lord` | 1900 | 2100 | 34 | 0 | 0 | -10 | 80 |  | 20 | 0 | fire 100% |
| Drillworm <br>`drillworm` | 1500 | 1200 | 41 | 0 | 15 | 16 |  | -5 | 15 | 15 | earth 100% |
| Elder Wyrm <br>`elder_wyrm` | 2700 | 2500 | 48 | 0 | 0 | 0 | 75 | 30 |  | 0 | energy 63%, physical 37% |
| Elf <br>`elf` | 100 | 42 | 6 | 0 | 20 | 0 | 0 | 0 | 0 | -10 | physical 100% |
| Elf Arcanist <br>`elf_arcanist` | 220 | 175 | 15 | 0 | -10 | 0 | 0 | 50 | 20 | 20 | death 51%, energy 26%, physical 23% |
| Elf Scout <br>`elf_scout` | 160 | 75 | 7 | 0 | 20 | 0 | 0 | 0 | 0 | -10 | physical 100% |
| Giant Spider <br>`giant_spider` | 1300 | 900 | 30 | 0 | 0 | 20 |  | -10 | 20 | 0 | earth 100% |
| Glooth Anemone <br>`glooth_anemone` | 2400 | 1755 | 42 | 0 | 0 | 0 |  | -5 | 10 | 35 | earth 72%, death 28% |
| Glooth Bandit <br>`glooth_bandit` | 2600 | 2000 | 46 | 15 | 0 | 10 |  | -5 | 20 | 20 | physical 100% |
| Glooth Brigand <br>`glooth_brigand` | 2400 | 1900 | 51 | 10 | -5 | 10 |  | 0 | 25 | 15 | physical 100% |
| Grim Reaper <br>`grim_reaper` | 3900 | 5500 | 30 | 25 | -10 | 65 | 40 | -10 | -10 | 80 | death 67%, physical 33% |
| Hellspawn <br>`hellspawn` | 3500 | 2550 | 44 | 10 | 30 | -10 | 80 | 40 | 10 | -5 | fire 100% |
| Hero <br>`hero` | 1400 | 1200 | 35 | 10 | 50 | 10 | 50 | 30 | 40 | -20 | physical 100% |
| Hydra <br>`hydra` | 2350 | 2100 | 27 | -5 | 30 | 50 |  | 0 | -10 | 0 | ice 60%, earth 40% |
| Insectoid Worker <br>`insectoid_worker` | 950 | 650 | 30 | 5 | 0 | -10 |  | -10 | -5 | 0 | — |
| Kongra <br>`kongra` | 340 | 115 | 18 | 0 | 0 | -15 | 10 | 20 | 5 | -5 | — |
| Lost Soul <br>`lost_soul` | 5800 | 4000 | 28 | 0 | -25 | 50 |  |  | 10 |  | death 100% |
| Merlkin <br>`merlkin` | 235 | 145 | 16 | 0 | 10 | -15 | 0 | 20 | 10 | -5 | fire 65%, energy 35% |
| Midnight Asura <br>`midnight_asura` | 3100 | 4100 | 55 | 0 | 30 | 10 | -10 | 10 | -10 |  | death 66%, energy 34% |
| Minotaur <br>`minotaur` | 100 | 50 | 11 | 0 | 10 | -10 | 0 | 20 | 0 | -10 | — |
| Minotaur Archer <br>`minotaur_archer` | 100 | 65 | 6 | 0 | 10 | -10 | 0 | 20 | 0 | -5 | physical 100% |
| Minotaur Guard <br>`minotaur_guard` | 185 | 160 | 15 | 0 | 10 | -10 | 0 | 20 | 0 | -10 | — |
| Minotaur Mage <br>`minotaur_mage` | 155 | 150 | 18 | 0 | 10 | -10 | 20 | 0 | 20 | -5 | fire 66%, energy 34% |
| Orclops Doomhauler <br>`orclops_doomhauler` | 1700 | 1450 | 35 | 10 | 0 | -10 | 30 | 15 | -10 | 10 | physical 100% |
| Orclops Ravager <br>`orclops_ravager` | 1200 | 1100 | 35 | 0 | 50 | 20 |  | 20 | -10 | 10 | physical 100% |
| Renegade Knight <br>`renegade_knight` | 1450 | 1200 | 38 | 15 | 50 | 0 | 20 | 20 | 35 | -10 | — |
| Sibang <br>`sibang` | 225 | 105 | 15 | 0 | 10 | -15 | 0 | 25 | 0 | -5 | physical 100% |
| Spectre <br>`spectre` | 1350 | 2100 | 40 | 90 | 0 | 1 |  | -8 | -8 |  | death 100% |
| Spider <br>`spider` | 20 | 12 | 2 | 0 | 0 | 0 | 0 | -20 | 0 | 0 | — |
| Stonerefiner <br>`stonerefiner` | 800 | 500 | 20 | -20 | 0 | -20 | 20 | -10 | 0 | 0 | physical 100% |
| Swamp Troll <br>`swamp_troll` | 55 | 25 | 6 | 0 | 0 | 0 | 15 | -5 | 0 | 0 | — |
| Swarmer <br>`swarmer` | 460 | 350 | 29 | 0 | 0 | -3 |  | -8 | 75 | 0 | death 100% |
| Tarantula <br>`tarantula` | 225 | 120 | 20 | 0 | 0 | -10 |  | -15 | 10 | 0 | — |
| Troll <br>`troll` | 50 | 20 | 6 | 0 | 10 | 0 | -10 | 0 | 20 | -10 | — |
| Valkyrie <br>`valkyrie` | 190 | 85 | 12 | -10 | 5 | 10 | 0 | 10 | 0 | -5 | physical 100% |
| Vicious Squire <br>`vicious_squire` | 1000 | 900 | 30 | 10 | 50 | 10 | 50 | 30 | 40 | -20 | physical 100% |
| Vile Grandmaster <br>`vile_grandmaster` | 1700 | 1500 | 40 | 20 | 50 | 10 | 25 | 25 | 25 | 0 | physical 100% |
| Werebadger <br>`werebadger` | 1700 | 1600 | 31 | 5 | -5 | -5 | 50 | -5 | 10 | 40 | death 67%, earth 33% |
| Werebear <br>`werebear` | 2400 | 2100 | 38 | 5 | -5 | 10 | 50 | -5 | 15 | 45 | death 100% |
| Wereboar <br>`wereboar` | 2200 | 2000 | 32 | 0 | -5 | 5 | 50 | -5 | 15 | 50 | — |
| Werefox <br>`werefox` | 1500 | 1600 | 40 | 5 | -10 | 0 | 40 | -10 | 10 | 40 | death 78%, physical 22% |
| Werehyaena <br>`werehyaena` | 2700 | 2200 | 36 | 0 | -25 | -20 | 40 | 50 | 0 | 0 | death 70%, earth 30% |
| Werehyaena Shaman <br>`werehyaena_shaman` | 2500 | 2200 | 38 | 0 | 5 | -20 | 40 | 25 | 0 | -5 | death 72%, earth 28% |
| Werewolf <br>`werewolf` | 1955 | 1900 | 36 | 0 | -5 | -5 | 75 | -5 | 15 | 55 | death 100% |
| Wyrm <br>`wyrm` | 1825 | 1550 | 34 | 0 | 0 | -5 | 75 | 20 |  | -5 | physical 53%, energy 37%, death 10% |


---

## Appendix — reading the bundle yourself

### The short way

```bash
python3 scripts/extract_catalog.py        # -> data/{monsters,hunts,items}.json
python3 scripts/fetch_server_config.py    # -> data/server-config.json
python3 scripts/rank_hunts.py --level 154
```

### By hand, from the terminal

The bundles are public static files — no login, no token, nothing to inspect in DevTools:

```bash
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

# 1. find the current hash (it changes on every deploy)
curl -s -A "$UA" https://baiakidle.com/jogar/ | grep -oE 'src="[^"]+\.js"'
#   -> src="/jogar/assets/index-Bso2MvjM.js"

# 2. download it (~2.8 MB, minified to one line)
curl -s -A "$UA" https://baiakidle.com/jogar/assets/index-Bso2MvjM.js -o game.js
```

The `-A` matters: Cloudflare returns **403** to curl's default user-agent.

Minified JS is one enormous line, so `grep` alone is unpleasant. Use `grep -oE` with context
windows to peek around a match:

```bash
# monster definitions
grep -oE '.{200}glooth_bandit:\{.{400}' game.js

# the hunt list
grep -oE '.{100}troll-cave.{600}' game.js

# pretty-print it instead
npx prettier --parser babel game.js > game.pretty.js   # slow, ~100k lines, but greppable
```

### In the browser

DevTools → **Sources** → `jogar/assets/index-*.js` → the `{}` *Pretty print* button at the bottom
left. Then Ctrl-F for `glooth_bandit` or `troll-cave`. This is the easiest way to *browse*, but note
the data is module-scoped — it is **not** reachable from the console via `window`, which is why the
extraction is done by parsing the text rather than by evaluating the page.

### Why the extractor doesn't just hardcode offsets

Minified variable names (`Ku`, `Uu`, `go`) and byte offsets change on every deploy. The script
locates everything by **code shape** instead — it finds the merge expression

```js
Object.entries(BASE).map(([e,a]) => { const n = OVERRIDE[a.name.toLowerCase()] ... })
```

and recovers whichever names are in play, then brace-matches the literals. If a future deploy
changes that shape the script fails loudly rather than emitting silently wrong data.

### Which bundle?

| URL | What |
|---|---|
| `/jogar/assets/index-*.js` | **The game.** tRPC call sites, Colyseus, combat log, and the catalog |
| `/assets/index-*.js` | The site + wiki. Also embeds the catalog (identical), but has no API calls |

They are versioned separately — a changed hash on one does not imply the other changed.
