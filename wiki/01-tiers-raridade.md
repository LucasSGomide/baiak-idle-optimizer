# Tiers e Raridade (Item Rarity)

> Source: https://baiakidle.com/#/wiki/tiers-raridade
> Scraped: 2026-07-24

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

The exact function, from the client bundle: `stack(a, b) = a + b − a·b/100`. It applies identically to
`Protect All` (attribute id 11) and to per-element absorb, and it is associative, so source order
doesn't matter. Two 20% sources give 36%, not 40%.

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

Confirmed in the client bundle as `atkPct += upLevel × 1` and `armorFlat += baseDef × upLevel × 0.005`.
Note the armor form: the gain is a percentage **of the item's own base defense**, so upgrade levels
are worth far more on a high-defense piece than on a weak one. The weapon form is a flat percentage
and is loadout-independent — but on a weapon whose base atk is 0 (bow, crossbow, rod) there is
nothing for it to multiply.

### Forge success chance

Applying a gem can fail, and the odds fall steeply with the level you are pushing to:

| Target level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Base chance | 60% | 50% | 40% | 30% | 20% | 10% | 7% | 5% | 4% | 3% | 2% | 1% |

Multiplied by a tier factor — `×1.0` Common, **`×1.5` Uncommon, `×1.3` Rare, `×1.15` Epic**, `×1.0`
Legendary and Mythical — and capped at 100%. Two consequences:

- **Mid tiers are the cheapest place to level a gem.** An Uncommon gets a 50% bonus to every roll; a
  Mythical gets none. Practise on low tiers, and expect the same gem count to go further there.
- **Levels past ~6 are a different economy.** Going 1→6 averages far fewer gems than 6→12 does.
  Budget accordingly rather than assuming linear cost.

*(From the bundle's `dB` × `mB` tables. Not yet cross-checked against the `gemas-forja` wiki page.)*

---

## Which attributes are worth rolling

The pool is the same 32 for everyone, but most of it is dead on any given character. Four rules
decide almost every case.

**1. An attribute is only worth what it multiplies.** Percentage attributes scale a base you already
have; if the base is zero or tiny, the attribute is worth nothing regardless of its rating.

| Attribute | Scales | Dead when |
|---|---|---|
| Weapon Attack | the weapon's `atk` value | the weapon's base atk is **0** (bow, crossbow, wand, rod) |
| Spell Damage | spell damage only | the vocation has no attack spells slotted in the rotation |
| Crit / Attack Speed / Frenzy / Onslaught / Execute | the **basic hit** | the basic hit is a rounding error next to your spells |
| Fire / Earth / … Damage | that element's share of your output | you deal none of that element |

The two most expensive mistakes are rating `Weapon Attack` highly on a zero-atk weapon, and writing
off `Spell Damage` on a vocation that turns out to cast (see [Magias](./07-magias.md) — every
vocation, Paladin included, casts from the rotation bar).

**2. Defense and Armor are physical-only.** They do nothing against magic or elemental damage. What
actually protects a ranged character against casters and dragons is the elemental `Protect` family,
which is why those two flat attributes rate poorly on anyone who isn't holding the frontline.

**3. `Protect <element>` beats `Protect All` roughly 3:1 — when you know the element.** Targeted is
+0.5%/level against one element; `Protect All` is +0.17%/level against all six. Take the targeted
roll on slots you re-gear per hunt, and `Protect All` on slots you don't want to touch. Both stack
multiplicatively with tree and imbuement protection, so they never overlap wastefully.

**4. Gems, not items, are the scarce resource.** Rolls are uniform random across all 32 ids, so the
attributes on a given item are not chooseable — but *which* ones you feed gems into is. A Rare
(2 attributes) rolling two relevant ones beats an Epic (3) rolling one relevant and two dead, because
the gems you would spend levelling the dead pair are gone. **Only level attributes that are top-tier
for that specific character.**

### Where the top-tier gear comes from

Legendary and Mythical **never drop from regular monsters** — room bosses and phase bosses are the
only source. A character that wants 4–5 attribute slots has to farm bosses; no amount of trash
clearing produces them. Every equipment slot that accepts rarity is worth farming, including ones a
vocation might not obviously use (see the shield note in
[Equipamentos](./08-equipamentos.md#armor-and-shield)).
