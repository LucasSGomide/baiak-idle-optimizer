# Árvore de Build (Build / Talent Tree)

> Source: https://baiakidle.com/#/wiki/build-tree
> Scraped: 2026-07-24

The Build Tree is the game's talent system, inspired by Wheel of Destiny / Path of Exile-style trees. Shapes your character beyond gear.

## Basics
- You gain **1 point per level** (retroactive — leveling grants the point immediately).
- **Each vocation has its own tree** (different themes per vocation).
- Unspent points are stored; allocate whenever you want.

## Node Types
| Type | Ranks | Cost |
|------|-------|------|
| Small (common node) | up to 10 | scaling (rank N costs more) |
| Notable (perk) | 1 | fixed (50–300 points) |

Fully closing a whole tree costs **~4,300–4,750 points** depending on vocation (sorcerer cheapest; knight most expensive) — long-term content. Prereqs are flexible: you can climb a line in both directions.

## What the Tree Gives

Most nodes add **passive bonuses** that stack with item rarity attributes: +% attack, +% HP, crit chance, elemental absorption, etc. Plus special perks with their own combat mechanics:

| Mechanic | Effect |
|----------|--------|
| Dodge | Chance to fully evade damage |
| Gift of Life | Survive a lethal blow, heal 40% HP (cooldown) |
| Momentum | Chance to shave seconds off cooldowns |
| Execute | Extra damage vs targets below 25% HP |
| Slash / Chain | Hits adjacent / chained targets |
| Precision | Chance to repeat the whole attack (double shot) |
| Battle Instinct | Extra defense per nearby monster (melee) |

## Example: Knight tree
Themes Fury / Blood / Fortress:
- Roots: Fury (+atk), Vigor (+HP), Plating (+armor).
- Smalls: Battle Haste (+atk speed), Sharpened Steel (+crit), Vampiric Blows (+life leech), elemental wards (+absorption).
- Perks: Combat Mastery, Berserk Mastery, Cleaving Strikes (area slash), Executioner (+40% vs low target), Gift of Life.
- Capstone — Avatar of Steel: +10% atk, +8% HP, +absorption to all elements.

## Vocation-specific themes (stated)
Each vocation has its own capstone-avatar and theme:
- **Druid:** Gift of Life and **ice chains** (chain damage on ice).
- **Sorcerer:** Beam Mastery and Momentum.
- **Paladin:** **Culling Shot** and **double shot** (Precision).
- **Monk:** Twin Palms.
- **Knight:** Fury/Blood/Fortress, Avatar of Steel.

## Respec (redistribute points)
- **Full-tree respec (gold):** 1,000 + 200 × points spent. (e.g. 50 points = 11,000 gold.)
- **Return 1 rank at a time:** 400 × points (more expensive per point — convenience).
- Respec is cheap early; experiment freely with builds as you unlock perks.

---

## How to approach a tree

- **Trees are per-character, not per-account.** There is no shared pool: a party funds each tree
  separately, so an under-levelled member is under-built as well as under-statted.
- **The signature perk is not the starting point.** Each vocation's identity mechanic (Paladin double
  shot, Druid ice chain, Knight cleave, Sorcerer beam, Monk twin palms) sits deep and costs 100–300
  points for its first link. Early on, the same points spread across cheap percentage nodes almost
  always win; the signature chain becomes correct once you can afford more than its first tier.
- **Elemental absorption nodes are usually a trap.** They cost 2–3 points per rank for a fraction of
  a percent, and the same protection is available from gear attributes and imbuements for zero talent
  points (see [Tiers e Raridade](./01-tiers-raridade.md) and [Imbuements](./03-imbuements.md)).
  **Buy defense with gold where you can, and spend talent points on what gold cannot buy.**
- **Respec while it's cheap.** At `1,000 + 200 × points spent`, a 50-point tree costs 11,000 gold to
  redo and a 200-point tree costs 41,000. Experiment early, commit late — and note that returning
  ranks one at a time (`400 × points`) is strictly worse per point than a full respec.
- **Verify a mechanic before you build around it.** Node effects and their prerequisites are in
  [`wiki/05`](./05-arvore-de-talentos.md); several widely-assumed facts about this tree turned out to
  be false when checked against the live API.
