# Elder Druid — Level 147 — Balanced Damage + Heal (Duo)

> **⚠️ STALE — Finéco is now level 163.** Live state: [characters/fineco-druid.md](../characters/fineco-druid.md).
> The allocation below is still exactly what's applied in-game, but four things need action:
> 1. **16 unspent talent points** (147/163) — 10% of a whole tree sitting idle, and enough to reach `Wild Chain I` or `Healing Link` outright.
> 2. **The rod cannot be imbued at all.** `springsprout rod` is tier 0 with **no imbuement slots** (confirmed in-game), so `Epiphany` — the single highest-value Druid imbuement, since magic level scales every spell *and* heal — is unavailable until a rod with slots is farmed. **This makes "farm a rod with imbuement slots" a top-priority gear target**, ahead of chasing rarity tiers on the same slot. Magic skill is now 87.
>    Note the rest of the gear *does* take imbuements and currently carries **none** — see [`party.md`](../party.md#-every-imbuement-has-expired).
> 3. **Element is now decided: ICE** ([`party.md`](../party.md#1-druid-element-ice-decided) — ice averages 0.973 party damage multiplier against earth's 0.854 over the 23 reachable hunts). Respec trigger 1 has therefore **fired**, but has not been acted on: the live rotation still runs *both* `exevo gran mas tera` and `exevo gran mas frigo`, so no element attribute or notable is paying full value.
>
> 4. **Half the rotation is now fire**, which this build funds nothing for: `exevo gran mas tera` (≥4), `exevo gran mas frigo` (≥4), `adori mas flam` (≥2, a **paid rune**), `exori flam`. Fire was 15.2% of druid damage in the baseline. Both nature spells are gated at ≥4 mobs, so on small pulls this character casts *only* fire — scaled by zero tree nodes.
>
> Also note the prereq rule was corrected to **ANY-of** (see [wiki/05](../wiki/05-arvore-de-talentos.md)) — cheaper routes to deep nodes exist than when this was written. Regenerate with `buildcode.py` before respeccing.

> Import code (paste into "Carregar de um código"):

```
BT1-D147-0300103000100100004022004800003000003
```

- **Vocation:** Elder Druid · **Level:** 147 (147 talent points, all spent)
- **Goal:** Balanced damage + healing for a duo — contributes kills while keeping the party alive
- **Context:** Duo with the Royal Paladin (who takes full damage and needs healing)
- **Element:** Undecided (ice vs earth) — damage is loaded into generic all-spell nodes
- **Survival:** ~15 pts reserved (Druid already has the built-in 10% support role damage reduction)

## Allocation (147/147)

| Node | Rank | Effect | Purpose |
|---|---|---|---|
| Nature's Wrath | 8 | spell dmg +16% | Core damage — boosts EVERY spell (ice + earth) |
| Winter Heart | 3 | spell dmg +7.5% | More all-spell damage |
| Frost Attunement | 4 | ice dmg +4% | Element damage (slight ice lean) |
| Terra Attunement | 3 | earth dmg +3% | Element damage (earth covered too) |
| Mending | 4 | spell heal +4% | Healing throughput |
| Lifebloom | 2 | spell heal +2.4% | Healing throughput |
| Blessing of the Grove | ★ notable | HP +6%, spell heal +6% | Pays into both heal AND survival |
| Barkskin | 3 | HP +3% | Survival |
| Sap Life | 2 | life leech +0.8% | Survival / self-sustain |
| Spring | 3 | mana +4.5% | Casting sustain |
| Frostbite | 1 | — | Gateway → Wild Focus |
| Wild Focus | 1 | — | Gateway → Blessing of the Grove |

**Net:** ~+23.5% spell damage (all spells) + ~+7% element · ~+12.4% spell healing · ~+9% HP + life leech + mana.
Roughly **~55% damage / ~30% heal / ~15% survival**.

## Rationale

- **Generic spell damage over element-specific notables.** Element is undecided, so damage lives in Nature's Wrath + Winter Heart (scale ALL spells). **Hail Storm skipped** — half its value (ice +8%) is dead if casting earth.
- **Blessing of the Grove is the only notable** — the single node that satisfies BOTH heal and survival, for 50 pts, leaving ~93 pts for an efficient spread of cost-1 smalls. Avoided Healing Link (~110 to unlock) which would kill the damage half.
- **Wild Chain I is unreachable at 147** (needs ~155 pts) — AoE-farm identity isn't available until ~lvl 155+.

## Rarity Attribute Tier List (farm targets)

> Per-level values, tier counts and drop sources are in [Tiers e Raridade](../wiki/01-tiers-raridade.md).
> This table is the ranking for *this* character; the ratings assume a rod loadout and a spell-based
> damage profile.

| Tier | Attribute | Per level | Why |
|---|---|---|---|
| **S** | Spell Damage | +0.5% | The only attribute that scales spells at all. Every point of the build's +23.5% tree damage multiplies with this |
| **S** | Ice Damage *or* Earth Damage | +0.5% | For a caster the spell **is** the element, so this applies to 100% of your output — same value as Spell Damage and stacks with it. **Conditional:** only after the element is locked (see respec trigger 1) |
| **A** | Spell Healing | +0.5% | Your half of the duo's job. Pairs with Blessing of the Grove + Mending/Lifebloom (~+12.4% tree) |
| **A** | Max HP | +0.5% | 5 HP/level makes the Druid the squishiest body in the game; % HP on a small base is cheap but you have nothing else defensive |
| **A** | Protect \<hunt element\> | +0.5% | Armor does nothing vs magic. Multiplicative stacking with imbuements means this is your real defense. Swap-set per hunt |
| **B** | Mana Leech | +0.4% | Works off spell damage. Good, but the Druid's mana pool (30/level) already covers most sessions — Spring gives +4.5% on top |
| **B** | Max Mana | +0.5% | Same reasoning: nice, rarely the binding constraint |
| **B** | Protect All | +0.17% | 1/3 the value of a targeted Protect, but never dead. Take it on a slot you don't want to re-gear per hunt |
| **B** | Loot / Exp | +1.0% | No combat value, biggest raw number in the pool. Worth keeping on an otherwise mediocre piece during farm sessions |
| **C** | HP Regen / MP Regen | +0.08% | 6× weaker than the leech/max attributes; only matters between pulls |
| **C** | Life Leech | +0.4% | Procs off spell damage so it isn't dead, but Sap Life already covers self-sustain and your healing is the real lever |
| **C** | Defense / Armor | +2 / +1 flat | Physical-only mitigation on a character that kites and never takes melee by design |
| **C** | Crit Chance | +0.35% | ⚠️ **Revised.** Crits *do* apply to spells (measured — see [`party.md`](../party.md#measured-facts)), so this is not dead. But the measured druid crit rate is **1.75%**, so it is scaling almost nothing today; it needs a large investment before it pays |
| **F** | Weapon Attack, Crit Damage, Onslaught, Attack Speed, Frenzy, Execute | — | These scale the **basic rod hit**, which is a rounding error next to your spells. Ignore completely |
| **F** | Fire / Energy / Holy / Death Damage | +0.5% | Dead unless your spell school changes |

**Forge discipline:** attribute gems are the scarce resource, not items. Only level S/A attributes. A Rare (2 attrs) rolling `Spell Damage` + `Ice Damage` beats an Epic (3 attrs) rolling `Spell Damage` + `Armor` + `HP Regen`.

**Roll priority by slot:** weapon/amulet/ring are the highest-multiplier slots — hold out for Spell Damage + element there. Helmet/armor/legs/boots are where Protect + Max HP live.

## Imbuement Priority by Slot

> Costs, durations and the full imbuement list are in [wiki/03](../wiki/03-imbuements.md).
> Slot count and accepted categories are decided by the item — this is priority order, fill top-down
> with what the piece accepts.

| Slot | 1st | 2nd | 3rd | Notes |
|---|---|---|---|---|
| **Rod (weapon)** | **Epiphany** (+1/+2/+4 magic level) | **Void** (mana leech 3/5/8%) | Vampirism | Epiphany is the single best imbuement you own — magic level scales **every spell and heal**. Powerful (+4 ML) is worth the 250k on your main rod |
| **Helmet** | Protect \<hunt element\> | — | — | Match to the hunt/boss damage type |
| **Armor** | Protect \<hunt element\> | — | — | Your biggest protection slot; different element than the helmet if the hunt mixes two |
| **Legs** | Protect \<hunt element\> | — | — | Same logic |
| **Boots** | **Swiftness** (+10/+15/+30 speed) | Protect \<hunt element\> | — | You kite for a living; speed is survival, not convenience |
| **Spellbook / offhand** | Protect \<hunt element\> | — | — | If it accepts magic level, Epiphany here instead — but **one imbuement per item**, so it can't duplicate the rod's |
| **Amulet / ring** | Protect \<hunt element\> | — | — | Usually protection-only; treat as rarity-attribute slots first |

**Elemental damage imbuements (Frost/Venom/Reap/…) are a trap on this build** — they convert a slice of the **basic hit** only, not spells. Zero value on a rod you're not auto-attacking with.

**Cost discipline:** Powerful Epiphany on the rod permanently; everything else Basic while scouting a hunt, upgrade the protection matching the element that's actually killing you. **Currently `Protect Physical`, measured** — see [`party.md`](../party.md#3-protect-imbuement).

## Respec triggers

> Respec costs are in [wiki/02](../wiki/02-build-tree.md#respec-redistribute-points).

1. **Once element is locked:** if **ice** → swap toward Hail Storm + Glacier/Permafrost; if **earth** → push Terra/Thorns/Overgrowth toward Wrath of Nature (~lvl 161).
2. **~Level 155+:** Wild Chain I becomes affordable — rod-cleave AoE farm identity for idle grinding.
3. **~Level 217+:** Gift of Life (survive a lethal blow) comes into budget — survival capstone for boss farming.
