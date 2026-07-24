# Equipamentos e Armas (Equipment & Weapons)

> Source: https://baiakidle.com/#/wiki/equipamentos
> Scraped: 2026-07-24 · Focus: Elder Druid + Royal Paladin optimization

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

## Notes for my Druid + Paladin build

### ✅ Spear + shield IS possible (in-game verified — wiki is wrong)

Both wiki pages claim the shield is Knight-exclusive. **Testing proves otherwise: the Paladin equips a shield.** Treat this as settled and build around it. What it unlocks:

- **A whole extra equipment slot** the previous planning wrote off — one more carrier of rarity attributes (`Protect <element>`, `Max HP`, `Defense`) and **one more imbuement slot** for elemental protection.
- **`Blockade`** (+1/+2/+4 shielding, from `03-imbuements.md`) becomes a live Paladin imbuement instead of a Knight-only curiosity.
- **A real defensive lever the Paladin tree cannot provide.** The tree's absorb nodes are point traps (Aegis maxed = 110 pts for +1% absorb-all); a shield costs **zero talent points** and stacks on top.
- The loadout decision becomes **spear + shield vs bow + ammo**, since bow/crossbow take the offhand.

**Open question worth testing:** does the Paladin train `shielding` at a usable rate? `04-vocacoes.md` says Paladin trains **distance** fast and says nothing about shielding. If shielding trains slowly, the shield's defense contribution stays low and its value is mostly the extra attribute/imbuement slot — still worth having, but not a tanking solution on its own.

**And the spear is strong for a second, independent reason:**

| Weapon | Base atk | Damage source |
|---|---|---|
| bow / crossbow | **0** | 100% from ammunition |
| spear | **25** | the weapon itself (thrown) |

### ⚠️ This likely invalidates `Weapon Attack` as the Paladin's S-tier attribute

The RP build's tier list rates `Weapon Attack` (+1.0%/level) as S-tier. That rating assumed the weapon has an attack value to multiply. **A bow's atk is zero.** If the game computes `weaponAtk × (1 + weaponAttackPct)`, then on a bow that attribute is multiplying zero and is worth **nothing** — while on a spear (atk 25) it works exactly as advertised.

**This is the leading candidate explanation for "the Paladin doesn't deal that much damage."** It is not yet confirmed — the attribute might apply to the resolved ammo+skill total instead. **Highest-priority thing to test in-game:** equip a spear, compare the tooltip/DPS against the bow, and check whether a `Weapon Attack` roll moves the number on each.

The same doubt applies to `Piercing Bolts` (physical dmg +1%/rank), which the current 165 build has 5 ranks in — that one scales a *damage type*, not weapon atk, so it is probably fine.

### Ammo is a recurring gold cost and a hidden level gate
Arrows charge **gold per shot**, so Paladin DPS has an ongoing running cost the Druid doesn't. `diamond arrow` needs **level 150** — at 165 it's available. Since bow damage *is* ammo damage, **upgrading ammo is the single most direct Paladin damage lever there is**, and it costs no talent points. Check what ammo is currently equipped before respeccing anything.

A spear sidesteps the per-shot gold cost entirely (it's the weapon, not consumed ammo) — worth pricing against a diamond-arrow bow over a long idle session.

### Druid rods ignore atk, skill, and armor
The rod shot rolls its own damage scaled by **Magic Level** only. Confirms:
- `Weapon Attack` / `Crit` / `Attack Speed` rarity attributes are **F-tier on a Druid rod** (already reflected in the ED tier list).
- `Epiphany` (+magic level) is the correct rod imbuement — it is the *only* stat that scales the rod's auto-attack, and it scales spells too.
- Rod damage is **elemental → ignores physical armor**, which is why `Wild Chain` cleave works well against armored trash.

### Armor is physical-only — confirmed a third time
Both characters kite and neither takes intended melee. This locks in the tier-list decision to rate `Defense`/`Armor` at C and elemental `Protect` attributes far higher, for both builds.

### Higher tier can beat higher base stat
The page states it explicitly. Concretely: don't auto-equip a bigger-atk spear over a Rare/Epic one with `Attack Speed` + `Life Leech` rolls. Run the comparison — this is exactly what the Forge/rarity system is for.
