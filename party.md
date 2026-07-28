# The party — state, decisions, open questions

Everything specific to **this** Elder Druid + Royal Paladin duo. The [`wiki/`](./wiki/) is generic
game knowledge and should stay that way; anything that names Finório or Finéco belongs here, in
[`builds/`](./builds/), or in [`measurements/`](./measurements/).

## Roster

| Character | Vocation | Level | Live state | Build |
|---|---|---:|---|---|
| **Finório** | Royal Paladin | **183** | [`characters/finorio-paladin.md`](./characters/finorio-paladin.md) | still on `rp-165`, **18 points unspent** · proposed: [`rp-183`](./builds/rp-183-divine-hybrid-spear-shield.md) |
| **Finéco** | Elder Druid | **163** | [`characters/fineco-druid.md`](./characters/fineco-druid.md) | still on [`ed-147`](./builds/ed-147-damage-heal-duo.md), **16 points unspent** |

Snapshot 2026-07-24 23:51. The limiting level for hunt gating is **163** — but no hunt unlocks
between 154 and 163, so the 23-hunt reachable set and every ranking below are unchanged.

> ⚠️ **34 unspent talent points across the party**, up from 15 a day earlier. That is roughly a fifth
> of the druid's entire allocated tree sitting idle. Neither proposed respec has been applied.

## Damage profile

| Character | Deals | Measured share |
|---|---|---:|
| Elder Druid | **ice**, **earth**, plus fire from runes | **65.8%** |
| Royal Paladin | **holy** (65%), **physical** (35%) | **34.2%** |

Coverage: **physical · holy · ice · earth** (+ fire via runes). Blind spots: **energy, death** —
only reachable through attack runes or an elemental damage imbuement.

Shares are from [`measurements/2026-07-25-glooth-baseline.md`](./measurements/2026-07-25-glooth-baseline.md)
(42 min, 11,598 combat entries, Glooth Bandit hunt, pre-respec).

## ⚠️ Every imbuement has expired

The 2026-07-24 23:51 snapshot shows **not one imbuement on either character**, across all 17
equipped items. A day earlier the paladin's bow carried Vampirism Powerful, Strike Powerful and
Void Intricate with ~2.6h of hunt time left; the baseline capture alone burned 42 minutes of it.

Two consequences, and the second is the important one:

1. **Re-imbuing is the cheapest damage available right now** — no respec, no farming, no RNG. It is
   also the party's entire life-leech and crit-chance layer.
2. **The baseline capture was taken on a fully un-imbued party.** Every number below describes gear
   weaker than normal operation. Re-imbuing before the post-respec capture would confound the
   comparison with the respec's effect — imbue *and* re-baseline, or capture the "after" un-imbued.

## Measured facts

From the same baseline. **These supersede any estimate elsewhere in the repo.**

- **Party crit rate is 2.48%** (druid 1.75%, paladin 3.19%). For the paladin this now **reconciles
  almost exactly** against the snapshot: tree `Keen Aim 2 + Precision 2 + Hawkeye 1` = 2.8%, plus
  `Crit Chance` on the boots = 0.35%, **total 3.15% vs 3.19% measured**. The earlier "panel says
  8.2%" reading is explained by Strike Powerful (+5% crit chance) having been live then and expired
  now — the panel was not wrong. The druid does *not* reconcile as cleanly (0.85% predicted vs 1.75%
  measured) and remains open.
- **Crits do apply to spells.** `crit:true` appears on holy, earth, fire and ice lines, not just
  physical. Crit is a party-wide stat, not a paladin-only one.
- The earlier claim that *holy crits noticeably more than physical* came from a 5½-minute slice and
  **did not survive the full capture** (holy 3.36% vs physical 2.85%, with ice lowest at 1.38%).
  Treat crit rate as uniform until something says otherwise.
- **Damage taken on this hunt is 100% physical** — zero elemental damage arrived across 1,474 hits.
  `Protect Physical` for as long as Glooth is the home hunt.
- **`fatal` (Onslaught) never fired in 11,598 hits** — there is no Onslaught attribute on the gear.
  That is a measurement of the gear, not of the proc rate.
- **Sustain is entirely one-way.** The druid healed the paladin 150k over 270 casts and burned 896
  mana potions; the paladin has no Magic Shield (0 mana absorbed, 241k HP taken raw) and drank 146
  health potions of its own.

## Hunt selection

Derived from the catalog in [`wiki/10`](./wiki/10-hunts-e-monstros.md) via
`python3 scripts/rank_hunts.py --level 154`. HP figures are live (base × 2.0).

### 1. Druid element: **ICE**, decided

Averaged over the 23 reachable hunts, ice gives a party damage multiplier of **0.973 vs earth's
0.854** — ~14% more total party damage, and earth's failures are concentrated on the best hunts:

| Hunt | ice | earth |
|---|---:|---:|
| Dragon Lair | **1.07** | 0.47 |
| Wyrm | **1.02** | 0.51 |
| Werehyaena | **1.15** | 0.76 |
| Werebadge | **1.00** | 0.66 |
| Asuras | **0.98** | 0.81 |

Ice wins 15 hunts, earth 6, 2 tie — and earth's wins are small (Grim Reaper 0.89 vs 0.84, Glooth
0.99 vs 0.93). Nothing reachable is meaningfully weak to earth. **Lock the druid into ice.** ⚠️ The live rotation still runs *both*
`exevo gran mas tera` and `exevo gran mas frigo`, so this decision has not been acted on.

### 2. Best hunts

| Rank | Hunt | Lvl | mult | live HP | xp/ehp | xp/h cap | gp/h cap | Verdict |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 1 | **Asuras** | 150 | 0.98 | 6,333 | 0.557 | 5,863,636 | 813,131 | **Best all-round.** Top-2 on every metric, near-neutral resists |
| 2 | **Dark Torturer** | 150 | 0.84 | 11,567 | 0.295 | 6,627,273 | **1,032,531** | Highest ceilings, but 11.5k HP per mob |
| 3 | **Grim Reaper** | 130 | 0.84 | 4,167 | **0.569** | 4,636,364 | 225,286 | Best XP density; poor gold, resists physical hard (0.62) |
| 4 | **Werehyaena** | 140 | **1.15** | 5,200 | 0.488 | 3,600,000 | 583,812 | Best multiplier of any reachable hunt — takes +15% from ice |
| 5 | **Wyrm** | 130 | 1.02 | 4,525 | 0.455 | 3,313,636 | 373,889 | Solid neutral filler |
| — | Glooth Bandit | 60 | 0.93 | 5,000 | 0.361 | 3,190,909 | 583,197 | *Current hunt* |

**Recommendation: move to Asuras (`asura-lair`, lvl 150)** — roughly **+84% XP ceiling and +39% gold
ceiling** over Glooth Bandit, with a better damage multiplier (0.98 vs 0.93) and **+54% on `xp/ehp`**,
so it wins in both regimes. Take Dark Torturer once XP/h at Asuras stops climbing with gear; Grim
Reaper edges it on pure XP density but pays a quarter of the gold.

Regenerate with `python3 scripts/rank_hunts.py --level 154`.

### 3. Protect imbuement

**Protect Physical** as the general-purpose choice — 42% of incoming damage averaged across reachable
hunts, and **100% of it on the current hunt, measured**. Switch to **Protect Death** if Asuras or
Grim Reaper becomes the home hunt: death is 63% of damage at Asuras, 83% at Grim Reaper, 82% at
Werebadge, 71% at Werehyaena.

### 4. Paladin elemental damage imbuement: **holy**

| Hunt | phys | holy | ice | earth | fire | energy | death | Best |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Asuras | 1.00 | 0.83 | 1.03 | 0.77 | 0.83 | 1.02 | 0.95 | energy (1.02), or leave physical |
| Dark Torturer | 1.00 | 1.18 | 0.70 | 0.70 | 1.00 | 0.83 | 0.97 | **holy** (1.18) |
| Grim Reaper | 0.62 | 1.12 | 0.78 | 0.87 | 1.06 | 1.06 | 0.73 | **holy** (1.12) |
| Werehyaena | 1.00 | 1.10 | 1.20 | 0.60 | 0.62 | 1.00 | 1.02 | **holy** (1.10) |
| Wyrm | 1.00 | 1.00 | 1.02 | 0.25 | 1.00 | 1.00 | 1.02 | neutral — skip |
| Glooth Bandit | 0.88 | 1.02 | 0.90 | 1.00 | 1.02 | 0.78 | 0.82 | fire/holy (1.02) |

Holy is already the paladin's second school and is best or tied-best on **4 of 6** shortlisted hunts,
including both level-150 targets. Skew the build toward holy rather than buying an off-element
imbuement. Note Grim Reaper resists physical at 0.62 — the paladin's spear damage is nearly halved
there, making it a druid-carried hunt.

> Not modelled: `Ballistic Mastery` (ignore 20% of monster elemental resistance) is not in the
> current build, so no pierce is applied. If taken, every resisted element above improves.

## Open decisions

| # | Question | Blocked on |
|---|---|---|
| 1 | Does the `rp-183` Divine Hybrid respec actually beat the glass cannon? | A post-respec capture on the same hunt, then the `/captures/compare` diff against the baseline |
| 2 | Spear + shield, or stay on the bow? | `Weapon Attack` on a spear (atk 25) vs a bow (atk 0) — the cleanest test of the zero-atk theory |
| 3 | **The druid, not the paladin, is running the rune.** Its rotation is `exevo gran mas tera` (≥4), `exevo gran mas frigo` (≥4), **`adori mas flam` (≥2)**, **`exori flam`** — half the slots are fire, and `adori mas flam` costs gold per cast. Fire was 15.2% of druid damage. Is it beating a third nature spell? | Nothing; compare in a capture |
| 4 | Lock the druid to ice — respec, and drop `exevo gran mas tera` from the rotation | Nothing; decision made, not executed. Note both nature spells are gated at `≥4` mobs, so on small pulls the druid casts *only* fire |
| 8 | **Re-imbue both characters** | Nothing. Highest value-per-effort item on this list |
| 5 | Farm a rod with imbuement slots for the druid | The `springsprout rod` is tier 0 with **no slots at all**, so `Epiphany` is unavailable |
| 6 | Roll an `Onslaught` attribute, then re-capture to get its real proc rate | Gear RNG |
| 7 | ~~Why does the bonuses panel disagree with measured crit?~~ **Largely answered** — the paladin reconciles to 3.15% predicted vs 3.19% measured once expired imbuements are accounted for. The druid's 0.85% vs 1.75% gap is still unexplained | Druid half only |
