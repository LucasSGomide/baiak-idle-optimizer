# Tiers e Raridade (Item Rarity)

> Source: https://baiakidle.com/#/wiki/tiers-raridade
> Scraped: 2026-07-24 · Focus: Elder Druid + Royal Paladin optimization

Equippable items can roll a **rarity (tier)**. Higher tier = more special attributes. This is the heart of the end-game build.

- **Ammo has NO rarity**: arrows/bolts never carry tier or attributes; they stack and the shot is defined by the ammo type, not the instance. They also don't enter the Forge (Forja).

## The 6 Tiers

| Tier | Name | Color | Attribute slots | Max attribute level |
|------|------|-------|-----------------|---------------------|
| 0 | Common | Gray | 0 | — |
| 1 | Uncommon | Green | 1 | 4 |
| 2 | Rare | Blue | 2 | 6 |
| 3 | Epic | Purple | 3 | 8 |
| 4 | Legendary | Orange | 4 | 10 |
| 5 | Mythical | Red | 5 | 12 |

Rule: **number of attributes = tier**. An Epic (tier 3) item has 3 attributes.

## Rarity Drop Chances

Higher tiers only drop from bosses.

| Tier | Normal monster (incl. wave boss) | Room boss |
|------|----------------------------------|-----------|
| Uncommon | Common | Frequent |
| Rare | Uncommon | Common |
| Epic | Rare | Uncommon |
| Legendary | Never drops | Very rare |
| Mythical | Never drops | Extremely rare |

**Want Legendary/Mythical? Hunt bosses.** Common monsters never drop the two highest tiers. Room bosses and the phase boss are the only source.

## The 32 Rarity Attributes

Each rare item rolls attributes from this pool. Tier defines how many (1 at Uncommon → 5 at Mythical) and the max level each can reach. Raise an attribute's level by applying **attribute gems** in the Forge. "Per level" = gain per applied level.

### Attack
| Attribute | Per level | Effect |
|-----------|-----------|--------|
| Weapon Attack | +1.0% | Increases weapon attack (applied before the hit roll, so it also multiplies the skill bonus) |
| Crit Chance | +0.35% | Critical hit chance |
| Crit Damage | +1.5% | Crit adds +50% base; this stacks on top |
| Onslaught | +0.5% | Chance of fatal blow — procs +60% damage; stacks with crit |
| Attack Speed | +0.5% | Attacks faster (reduces interval between hits) |
| Frenzy | +0.25% | Also attack speed — adds to the same place as Attack Speed |
| Execute | +0.25% | Extra damage vs targets below 25% HP (stacks with the tree talent) |
| Spell Damage | +0.5% | Spell damage (does NOT affect basic hit/shot) |

### Elemental Damage
| Attribute | Per level | Effect |
|-----------|-----------|--------|
| Fire / Earth / Energy / Ice / Holy / Death Damage | +0.5% each | Increases that element's damage. Only applies to the elemental part of your attack — a weapon without that element gains nothing |

### Defense
| Attribute | Per level | Effect |
|-----------|-----------|--------|
| Defense | +2 (flat) | Reduces physical damage taken |
| Armor | +1 (flat) | Same — adds to physical mitigation |
| Protect Fire/Earth/Energy/Ice/Holy/Death | +0.5% each | Absorbs that element. This (not armor) protects against dragons/casters, since armor doesn't reduce magic damage |
| Protect All | +0.17% | Absorbs all 6 elements at once (worth less per level) |

**Protection stacking:** protections from different sources (items, build tree, imbuements) stack **multiplicatively** — each new source only reduces what's left. Absorption never hits 100% (no immunity), but can pass 80% (no fixed cap).

### Sustain
| Attribute | Per level | Effect |
|-----------|-----------|--------|
| Life Leech | +0.4% | Converts damage dealt into HP |
| Mana Leech | +0.4% | Converts damage dealt into mana |
| Max HP | +0.5% | Increases max HP |
| Max Mana | +0.5% | Increases max mana |
| HP Regen | +0.08% | Speeds passive HP regen |
| MP Regen | +0.08% | Speeds passive mana regen |
| Spell Healing | +0.5% | Increases how much your healing spells heal |

**Area leech penalty:** on a multi-target hit, only the first target gives 100% leech — each extra target gives 10% (same as Tibia).

### Gains
| Attribute | Per level | Effect |
|-----------|-----------|--------|
| Loot | +1.0% | Increases gold from loot (not item chance) |
| Exp | +1.0% | Increases XP per kill |

## Attribute IDs (for reading API / save data)

The `characters.list` API returns rolled attributes as `{id, level}`. Extracted from the client bundle (`l4`) and verified 2026-07-24 — this is the exact table the game uses. Bonus is **strictly linear**: `value = bonus × level`, no diminishing returns.

| id | Attribute | Per level | | id | Attribute | Per level |
|---|---|---|---|---|---|---|
| 1 | Weapon Attack | +1.0% | | 17 | Protect Death | +0.5% |
| 2 | Defense | +2 flat | | 18 | Attack Speed | +0.5% |
| 3 | Armor | +1 flat | | 19 | Spell Damage | +0.5% |
| 4 | Onslaught | +0.5% | | 20 | Spell Healing | +0.5% |
| 5 | Crit Chance | +0.35% | | 21 | Max HP | +0.5% |
| 6 | Crit Damage | +1.5% | | 22 | Max Mana | +0.5% |
| 7 | Life Leech | +0.4% | | 23 | HP Regen | +0.08% |
| 8 | Mana Leech | +0.4% | | 24 | MP Regen | +0.08% |
| 9 | Loot | +1.0% | | 25 | Execute | +0.25% |
| 10 | Exp | +1.0% | | 26 | Frenzy | +0.25% |
| 11 | Protect All | +0.17% | | 27 | Fire Damage | +0.5% |
| 12 | Protect Fire | +0.5% | | 28 | Earth Damage | +0.5% |
| 13 | Protect Earth | +0.5% | | 29 | Energy Damage | +0.5% |
| 14 | Protect Energy | +0.5% | | 30 | Ice Damage | +0.5% |
| 15 | Protect Ice | +0.5% | | 31 | Holy Damage | +0.5% |
| 16 | Protect Holy | +0.5% | | 32 | Death Damage | +0.5% |

**Rolls are uniform random** across all 32 ids — `hB(tier, rng)` picks `tier` distinct ids from the full pool, each at level 1. No weighting toward useful stats, which is why gem investment should go only into S/A-tier rolls.

## Item Upgrade

Beyond attributes, raise the item's **upgrade level** with **upgrade gems** to boost the base stat:
- **Weapon:** +1% damage per upgrade level.
- **Armor:** +0.5% defense per upgrade level.

---

## Notes for my Druid + Paladin build

- **Both are "Atiradores" (ranged casters/shooters)** — neither tanks. Prioritize sustain + damage attributes over Defense/Armor (which only mitigate physical, and you're kiting anyway). Elemental **Protect** attributes matter more than Armor for survival vs casters/dragons.
- **Druid (caster):** prioritize `Spell Damage`, `Spell Healing`, `Max Mana`, `Mana Leech`, and the element(s) your spells deal (Ice/Earth/Energy/Death depending on rod). `Weapon Attack`/`Crit` are wasted on a pure caster — spell damage is separate from the basic hit.
- **Paladin (distance):** prioritize `Weapon Attack`, `Crit Chance`, `Crit Damage`, `Onslaught`, `Attack Speed`/`Frenzy`, `Life Leech`. `Spell Damage` is low value for Paladin (bow shots are basic attacks, not spells).
- **Shared / synergy items:** armor & shield pieces rolling `Protect All` or matched elemental protects + `Max HP`/`Max Mana` are class-agnostic and can transfer between the two if the slot fits. `Exp`/`Loot` attributes are universal.
- **Shields are a Paladin farm target** (verified in-game — the wiki's Knight-only claim is wrong, see [08-equipamentos.md](./08-equipamentos.md#armor-and-shield)). On a `spear + shield` Paladin the shield is a **5th defensive slot** carrying `Protect <element>` / `Max HP` / `Defense` rolls plus its own imbuement — all for zero talent points. When farming bosses for Legendary/Mythical drops, a high-tier shield is now worth as much to the Paladin as a high-tier armor.
- **Legendary/Mythical only from bosses** — plan boss farming for the top-tier gear that carries 4–5 attributes.
