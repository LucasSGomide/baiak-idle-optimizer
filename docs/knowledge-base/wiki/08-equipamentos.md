# Equipamentos e Armas (Equipment & Weapons)

> Source: https://baiakidle.com/#/wiki/equipamentos
> Scraped: 2026-07-24

Your damage and your defense come from equipment. **The weapon depends on vocation**; armor, shield and amulets work for anyone (respecting restrictions).

## Weapons by vocation

### Knight (melee)
Swords, axes and maces — **exclusive to the Knight**. Attack grows as you progress:

`hand axe (10)` → `short sword (11)` → `longsword (17)` → `broadsword (26)` → `double axe / halberd (35)` → `dragonbone staff (35)` → `dragon hammer (32, club damage)`

**Falcon** weapons (boss drop) are a step above: falcon battleaxe **57**, falcon longsword **56**, falcon mace **52**. The real top end is **cosmic** (cosmic battleaxe/razor/bludgeon, atk **83**).

### Monk (fist)
Uses **fist** weapons, not the Knight's swords/axes — cannot equip any of them. Starts with `light jo staff` (atk 10).

### Paladin (distance)
`spear (atk 25, thrown)` → `bow` and `crossbow`.

> **⚠️ The bow has no atk — the arrow does the hitting.**
> **bow and crossbow have atk ZERO**: all shot damage comes from the **equipped ammunition**. What defines your shot is the arrow/bolt, not the bow. **Without compatible ammo in the slot, the Paladin does not shoot.**

**The spear (atk 25) is a thrown weapon that carries its own attack value** — unlike bow/crossbow.

### Sorcerer (energy/fire)
`wand of vortex (8–18)` → `wand of inferno (56–74)`

### Druid (earth/ice)
`snakebite rod (8–18)` and superior rods.

> **⚠️ Wands and rods use neither atk nor skill.**
> The wand/rod shot rolls **its own damage** (the range shown above), scaled by **Magic Level** — not by the weapon's atk and not by weapon skill. The damage is **elemental** (ignores physical armor).

## Armor and shield

Everyone uses **helmet, armor, legs and boots**.

> **🔴 WIKI ERROR — corrected by in-game testing (2026-07-24).**
> The page claims: *"Só o Knight usa escudo (→→), que soma shielding na defesa — o Monk luta de duas mãos (punho) e não tem slot de escudo."*
> **This is false. The Paladin CAN equip a shield**, verified in-game by direct testing. A `spear + shield` loadout works.
> `wiki/04-vocacoes.md` repeats the same wrong claim. Both are flagged for a report upstream.

A shield adds `shielding` to defense. The Monk genuinely has no shield slot (two-handed fist weapon) — that part is believed correct.

> **⚠️ Armor reduces physical damage only.**
> Armor's defense mitigates physical blows. **Magic and elemental attacks pass straight through it** — which is why elemental absorption (from rarity attributes and the build tree) is what protects you against dragons and casters.

## Ammunition (Paladin)

- Bows use **arrows**; crossbows use **bolts**.
- **Ammo does not disappear from inventory** — each shot charges a **gold cost** (counted in the Supply Analyser).
- Some ammo has a **level requirement**: `diamond arrow` requires **level 150**.
- Per-shot values live on the *Custos de Consumo* page.

## Two-handed weapons

Some weapons are **two-handed and block the shield**. The trade is worth it when the extra atk beats the shield's lost defense — **generally yes for shooters, not always for tanks**.

**Now directly relevant to the Paladin** (since the shield slot does exist): the `spear` is thrown/one-handed and leaves the offhand free, while `bow`/`crossbow` occupy it. So the real Paladin choice is **spear + shield** vs **bow + ammo**, not just a weapon swap.

## Swapping equipment

When a better item drops, equip it yourself in the equipment panel on the right of the screen. Compare carefully: **a higher-tier item can beat one with a bigger base stat**, because rarity attributes (crit, leech, absorption…) enter the calculation.

See [Tiers e Raridade](./01-tiers-raridade.md) and Gemas e Forja to push items further.

---

## What the weapon table implies for a build

### Base atk is 0 on three of the five weapon families

This is the most consequential and least obvious fact on this page:

| Weapon | Base atk | Where the damage comes from |
|---|---|---|
| Melee (sword/axe/club) | 10–83 | the weapon, scaled by melee skill |
| Fist | 10+ | the weapon, scaled by fist skill |
| **Spear** (thrown) | **25** | the weapon itself |
| **Bow / crossbow** | **0** | **100% from the equipped ammunition** |
| **Wand / rod** | **0** | its own damage roll, scaled by Magic Level |

**The `Weapon Attack` rarity attribute (+1.0%/level) multiplies base atk.** On a bow, a crossbow, a
wand or a rod there is nothing to multiply, so a stat that looks like the best offensive roll in the
game is worth approximately nothing. Verify a weapon's base atk before rating that attribute — this
is the single easiest way to waste forge gems.

The same reasoning does **not** apply to attributes that scale a damage *type* (`Physical Damage`,
`Holy Damage`) or the hit itself (`Crit`, `Attack Speed`) — those work regardless of base atk.

### The Paladin loadout is a genuine fork

Since bow and crossbow occupy the offhand and the spear does not, the choice is **spear + shield**
versus **bow + ammo** — not a weapon swap:

| | spear + shield | bow + ammo |
|---|---|---|
| Base atk | 25 (real, and `Weapon Attack` works) | 0 (all damage from the arrow) |
| Offhand | shield: a whole extra rarity + imbuement slot, plus `shielding` defense | quiver/ammo |
| Running cost | none | **gold per shot**, continuously |
| Damage lever | forge the weapon | **upgrade the ammo** |

Neither is strictly better, but they are optimised differently. On the bow route, *upgrading
ammunition is the most direct damage increase available and costs no talent points* — check what
ammo is equipped before touching anything else. Note the hidden level gates: `diamond arrow` requires
**level 150**.

**Open question:** does a Paladin train `shielding` at a usable rate? The vocation page says only that
Paladin trains *distance* fast. If shielding trains slowly, a shield's defense contribution stays
small and its real value is the extra attribute and imbuement slot — still worth having, but not a
tanking solution on its own.

### A rod is scaled by exactly one stat

The rod/wand shot rolls its own damage against **Magic Level** — not atk, not weapon skill. So on a
caster weapon, `Weapon Attack` / `Crit` / `Attack Speed` are dead, and `Epiphany` (+magic level) is
the only imbuement that touches the auto-attack at all (and it scales every spell and heal besides).
Rod damage is also **elemental**, so it bypasses physical armor entirely — which is why caster
auto-attacks hold up against heavily armored trash where a physical hit does not.

### Defense is bought in the slots armor doesn't cover

Armor mitigates physical only. For any character that faces casters or dragons, the defensive budget
belongs in elemental `Protect` attributes and protection imbuements rather than in raw armor value —
and those stack multiplicatively across gear, tree and imbuement (see
[Tiers e Raridade](./01-tiers-raridade.md#defense)).

### Compare items, don't assume

A higher-tier item with relevant rolls routinely beats one with a bigger base stat. Two `Attack Speed`
and `Life Leech` rolls on a Rare spear can outweigh several points of base atk on a Common one —
which is the entire point of the rarity system. Run the comparison rather than auto-equipping the
bigger number.
