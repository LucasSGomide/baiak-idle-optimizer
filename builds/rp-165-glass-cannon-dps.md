# Royal Paladin — Level 165 — Glass-Cannon DPS

> # 🗄️ DEPRECATED — do not build from this file
>
> **Superseded by [rp-183-divine-hybrid-spear-shield.md](./rp-183-divine-hybrid-spear-shield.md).**
> Retained as a record of what was tried and why it was abandoned — every rating below was reached
> honestly from what was known at the time, and the failure was in the premises, not the arithmetic.
>
> **Still the tree applied in-game** as of 2026-07-25 (165 of Finório's **183** points, **18 unspent**),
> so it is also the "before" side of the pending respec comparison. Live state:
> [`characters/finorio-paladin.md`](../characters/finorio-paladin.md).
>
> **The measured verdict (2026-07-25):** this tree puts ~93 of its 165 points into `atkPct`,
> `attackSpeedPct` and `dmg_physical`, and **zero** into holy — while the combat log shows holy is
> **65.5%** of this character's damage. That is the quantitative statement of the failure
> ([baseline report](../measurements/2026-07-25-glooth-baseline.md)).
>
> ### The three premises that were wrong
>
> | Assumed | Actually |
> |---|---|
> | Spell damage is dead for a Paladin | **False.** Four spells (Ethereal Spear, Divine Caldera, Divine Barrage, Salvation), all scaling on **distance skill** — see [wiki/07](../wiki/07-magias.md) |
> | `Weapon Attack` is S-tier | **A bow's atk is 0.** The attribute multiplies nothing on a bow; it works as advertised on a spear (atk 25) — see [wiki/08](../wiki/08-equipamentos.md) |
> | The Paladin has no shield slot | **False**, verified in-game. Defense can be bought with gold instead of talent points |
>
> A fourth correction landed later: tree prerequisites are **ANY-of**, not all-of, so several nodes
> taken here as gateways were never required.
>
> **The lesson, and the reason this file is kept:** all three were plausible Tibia intuitions that
> nobody checked against the game. The build's arithmetic was fine and it still underperformed.

> Import code (paste into "Carregar de um código"):

```
BT1-P165-02000000100001000380501200083000000300303
```

- **Vocation:** Royal Paladin · **Level:** 165 (165 talent points, all spent)
- **Goal:** Maximum single-target DPS, all-in glass cannon (no survival reserve)
- **Context:** Duo with the Elder Druid healer
- **Weapon assumption:** Bow with Strike (crit), Vampirism (life leech), Void (mana leech) imbuements — **no elemental damage imbuement**, and ~5% crit chance from gear.

## Allocation (165/165)

| Node | Rank | Stat | Purpose |
|---|---|---|---|
| Might | 8 | atk +12% | Top value (1.5%/rank), ~linear DPS |
| Rapid Fire | 8 | attack speed +12% | More shots = more damage + leech procs |
| Piercing Bolts | 5 | physical dmg +5% | Shots are physical — pure DPS |
| Marksman | 3 | atk +6% | Flat attack scaling |
| Swift Quiver | 3 | attack speed +6% | More attack speed |
| Volley | 3 | attack speed +6% | More attack speed |
| Zealot | 3 | atk +6% | More flat attack |
| Relentless | 3 | atk +7.5% | Deep atk node, still great value |
| Keen Aim | 2 | crit chance +1% | Builds low crit chance |
| Precision | 2 | crit chance +1% | Builds low crit chance |
| Power Shot | 1 | — | Prereq only (crit-dmg dead at 5% crit) |
| Deadly Aim | 1 | — | Gateway → Volley + Zealot |
| Hawkeye | 1 | — | Gateway → Relentless |

**Net:** ~+31% attack, ~+24% attack speed, +5% physical, +2% crit chance.

## Rationale

- **No notables.** At 165 pts, Sharpshooter / Positional Tactics / Double Shot I all lose to spreading attack + attack-speed ranks. Double Shot only pays off once Double Shot II/III are also affordable (~lvl 300+).
- **Zero points in holy / elemental / spell-damage / Ballistic Mastery** — they only boost the elemental slice of a shot, and the bow has no elemental damage imbuement.
- **Crit-damage nodes ~ignored** — with ~5% crit chance they add ~+0.1% DPS/rank. Power Shot/Deadly Aim/Hawkeye are here only as cheap gateways.

## Rarity Attribute Tier List (farm targets)

> Values from [Tiers e Raridade](../wiki/01-tiers-raridade.md). Tiering is done as **% DPS gained per attribute level**, at this build's actual crit chance (~5% gear + 2% tree + 5% from a Strike imbuement ≈ **~12%**).
> **Ammo has no rarity** — arrows/bolts never roll attributes. Don't farm for them.

| Tier | Attribute | Per level | DPS/level | Why |
|---|---|---|---|---|
| **S** | Weapon Attack | +1.0% | ~+1.0% | Applied before the hit roll, so it multiplies your distance skill bonus too. Twice the value of anything else in the pool — always your first roll |
| **A** | Attack Speed | +0.5% | ~+0.5% | Straight multiplier on shots/second, and every extra shot is another leech + crit + Onslaught roll |
| **A** | Crit Chance | +0.35% | ~+0.3% | Each crit is worth +50% base, +90% if you're running Powerful Strike. This is also what un-bricks the crit-damage half of the pool |
| **A** | Onslaught | +0.5% | ~+0.3% | +60% damage proc, stacks with crit, and **needs no setup** — unlike Crit Damage it's good at your current crit chance |
| **A** | Life Leech | +0.4% | — | You take full damage (no role reduction) and the Druid can't out-heal everything. This is the attribute that lets the glass cannon keep firing |
| **B** | Frenzy | +0.25% | ~+0.25% | Identical mechanic to Attack Speed at half the rate. Fine filler, never a reason to keep an item |
| **B** | Max HP | +0.5% | — | 10 HP/level base; the only other thing standing between you and the floor |
| **B** | Protect \<hunt element\> | +0.5% | — | Armor doesn't stop magic. Multiplicative with imbuement protection. Swap-set per hunt |
| **B** | Loot / Exp | +1.0% | — | Largest raw numbers in the pool with zero combat value — keep on a piece that rolled nothing else useful |
| **C** | Crit Damage | +1.5% | ~+0.18% | **Currently near-dead**: at ~12% crit you only cash it in 1 shot in 8. Flips to **S-tier above ~30% crit** — same trigger as respec #1 |
| **C** | Protect All | +0.17% | — | 1/3 a targeted Protect, but never dead on a piece you won't re-gear per hunt |
| **C** | Execute | +0.25% | — | Only applies below 25% target HP; on trash the mob is already dead, on bosses it's a real but small window |
| **C** | Mana Leech / Max Mana / MP Regen | +0.4% / +0.5% / +0.08% | — | Shots cost no mana; only relevant for utility spell uptime. Void already covers it |
| **C** | Defense / Armor | +2 / +1 flat | — | Physical-only, and the whole build is "don't get hit" |
| **D** | HP Regen | +0.08% | — | 6× weaker than Max HP, only ticks between pulls |
| **F** | Spell Damage | +0.5% | 0 | Shots are basic attacks — explicitly does **not** affect the hit/shot |
| **F** | Fire / Earth / Energy / Ice / Holy / Death Damage | +0.5% | 0 → ~+0.25% | Dead with no elemental imbuement. If you run **Powerful Frost/Scorch** (50% conversion), the matching element attribute becomes ~half-value (~B) — but only that one element, only while the imbuement is live |

**Forge discipline:** only spend attribute gems on S/A. A Rare (2 attrs) with `Weapon Attack` + `Attack Speed` beats an Epic (3 attrs) with `Crit Damage` + `Spell Damage` + `Armor` at your crit chance.

**Roll priority by slot:** bow, amulet, and ring carry the DPS attributes (Weapon Attack / Attack Speed / Crit Chance / Onslaught). Helmet/armor/legs/boots are the Life Leech + Max HP + Protect slots. **Legendary/Mythical only drop from room bosses** — the 4–5 attribute pieces are worth dedicated boss runs.

## Imbuement Priority by Slot

> Cost per application: Basic 7.5k / Intricate 60k / Powerful 250k · 24h of **hunt time**, pauses in town.
> Slot count and accepted categories are decided by the item — this is priority order, fill top-down with what the piece accepts.

| Slot | 1st | 2nd | 3rd | Notes |
|---|---|---|---|---|
| **Bow (weapon)** | **Precision** (+1/+2/+4 distance) | **Strike** (crit dmg +5/15/40%, **+5% crit chance at any tier**) | **Vampirism** (life leech 5/10/25%) | Precision raises distance skill, which multiplies every shot — the safest 250k you'll spend. Strike is worth it for the flat +5% crit chance *even at Basic* (7.5k), since your crit chance is the bottleneck, not your crit damage |
| **Bow — 4th slot / swap** | **One** elemental damage imbuement matched to the hunt | — | — | **Only the first active damage imbuement counts** — never run two. Powerful (50% conversion) vs a monster weak to that element is a large gain; against a resistant one it's a loss |
| **Helmet** | Protect \<hunt element\> | — | — | Match the hunt/boss damage type |
| **Armor** | Protect \<hunt element\> | — | — | Biggest protection slot; you're the one without the 10% role damage reduction |
| **Legs** | Protect \<hunt element\> | — | — | Same logic |
| **Boots** | **Swiftness** (+10/+15/+30 speed) | Protect \<hunt element\> | — | Kiting is your entire survival plan. Powerful Swiftness on the Paladin before the Druid if you can only afford one |
| **Shield** (spear loadout only) | Protect \<hunt element\> | `Blockade` (+1/+2/+4 shielding) | — | **The Paladin can equip a shield** — verified in-game, contra the wiki. Free extra slot: pick a *different* element than the armor to cover two damage types. Blockade's value depends on whether Paladin shielding trains at a usable rate (untested) |
| **Amulet / ring** | Protect \<hunt element\> | — | — | Usually protection-only; farm these for rarity attributes instead |

**One imbuement per item** — Strike and Precision must sit on the same bow in different slots, and neither can be doubled up.

**Protection element cheat-sheet:** Dragon Hide = fire · Quara Scale = ice · Cloud Fabric = energy · Snake Skin = earth · Demon Presence = holy · Lich Shroud = death (weaker: 2/5/10%).

**Cost discipline:** Powerful Precision + Powerful Vampirism live on the main bow permanently. Strike at Basic is enough until crit chance is built (you're buying the +5% chance, not the +5% damage) — upgrade to Powerful at the same time you hit respec trigger #1. Everything else Basic while scouting, upgrade after you see what's killing you.

**Duo pairing:** if the Druid locks Ice, run **Frost** on the bow and hunt ice-weak content so both characters exploit the same resistance profile — see [ED build](./ed-147-damage-heal-duo.md).

## Respec triggers (respec cost: 1,000 + 200 × points spent)

1. **Gear reaches ~30%+ crit chance:** respec into Power Shot, Deadly Aim, and Sharpshooter — crit damage flips from worthless to top-tier.
2. **~Level 215+:** Double Shot I → II and Culling Shot (execute) come into budget — the real Paladin DPS ceiling.
