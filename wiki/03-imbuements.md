# Imbuements

> Source: https://baiakidle.com/#/wiki/imbuements
> Scraped: 2026-07-24 · Focus: Elder Druid + Royal Paladin optimization

Imbuements enchant an equippable item with a combat bonus: leech, crit, damage, elemental protection, skill, or speed. Unlike rarity (rolled on drop), imbuements you **choose and pay for** — and they **expire with hunt time**.

## Where to apply
Each item has a **fixed number of imbuement slots**, and the item decides how many slots and which categories it accepts. A weapon usually accepts crit, leech, and elemental damage; armor/shield accepts protections; each weapon type accepts its matching skillboost.

> **⚠️ Some items have ZERO imbuement slots — imbuing is gated on the item, not the character.**
> Verified in-game 2026-07-24: the Druid's `springsprout rod` accepts **no imbuements at all**, so `Epiphany` is simply unavailable until a rod with slots is farmed. Meanwhile the Paladin's `elvish bow` carries three (Vampirism, Strike, Void).
> **Consequence:** "apply imbuement X" is never actionable on its own — check the item has a slot for it first. A weapon with imbuement slots can be worth more than a higher-tier one without, and slot count is a legitimate reason to farm a replacement.
> The `characters.list` API exposes an `imbues` array on items that have imbuements applied, but **does not report slot capacity** — so an empty/absent array can mean either "empty slots" or "no slots". Only the in-game imbuement window distinguishes them.

- Open the item's imbuement window (same area as the Forge), pick imbuement + tier, pay gold.
- **No rare materials, no failure chance** (unlike Tibia): pay = applied.
- **One imbuement per item:** the same imbuement can't fill two slots of one item. Removing an imbuement from a slot is **free**.

## The 3 Tiers
| Tier | Cost |
|------|------|
| Basic | 7,500 g |
| Intricate | 60,000 g |
| Powerful | 250,000 g |

## Duration: 24 hours of hunt time
Every imbuement lasts **24h of hunt time** — drains only while the party is hunting (like Prey and boosts). In town, offline, or in the arena, time pauses; a stored item (unequipped) doesn't drain. When it hits zero the slot empties; just reapply.

## Imbuement Families

### Attack & Sustain (weapons)
| Imbuement | Effect | Basic | Intricate | Powerful |
|-----------|--------|-------|-----------|----------|
| Vampirism | Life Leech | 5% | 10% | 25% |
| Void | Mana Leech | 3% | 5% | 8% |
| Strike | Crit Damage | +5% | +15% | +40% |

**Strike also gives crit chance:** beyond the crit damage above, Strike adds **+5% crit chance** at any tier.

### Elemental Damage
Converts a slice of your basic physical hit/shot into that element — great vs monsters weak to it. **Only the first active damage imbuement counts.**

| Imbuement | Converts to | Basic | Intricate | Powerful |
|-----------|-------------|-------|-----------|----------|
| Scorch | Fire | 10% | 25% | 50% |
| Frost | Ice | 10% | 25% | 50% |
| Electrify | Energy | 10% | 25% | 50% |
| Venom | Earth | 10% | 25% | 50% |
| Reap | Death | 10% | 25% | 50% |

### Elemental Protection (armor, shield, etc.)
Absorbs part of that element's damage. Multiple protection sources stack multiplicatively (see Tiers e Raridade).

| Imbuement | Protects from | Basic | Intricate | Powerful |
|-----------|---------------|-------|-----------|----------|
| Dragon Hide | Fire | 3% | 8% | 15% |
| Quara Scale | Ice | 3% | 8% | 15% |
| Cloud Fabric | Energy | 3% | 8% | 15% |
| Snake Skin | Earth | 3% | 8% | 15% |
| Demon Presence | Holy | 3% | 8% | 15% |
| Lich Shroud | Death | 2% | 5% | 10% |

### Skill
Every skillboost gives **+1 / +2 / +4** at Basic / Intricate / Powerful. Slash, Chop, Bash all boost the same melee skill (in idle, sword/axe/club are one skill); only the accepting weapon differs.

| Imbuement | Skill | Basic | Intricate | Powerful |
|-----------|-------|-------|-----------|----------|
| Slash | melee (sword) | +1 | +2 | +4 |
| Chop | melee (axe) | +1 | +2 | +4 |
| Bash | melee (club) | +1 | +2 | +4 |
| Precision | distance | +1 | +2 | +4 |
| Punch | fist | +1 | +2 | +4 |
| Blockade | shielding | +1 | +2 | +4 |
| Epiphany | magic level | +1 | +2 | +4 |

### Speed
| Imbuement | Effect | Basic | Intricate | Powerful |
|-----------|--------|-------|-----------|----------|
| Swiftness | Speed | +10 | +15 | +30 |

## Tips
- Match the imbuement to the hunt: elemental damage imbuement pays off when the hunt has monsters weak to that element.
- Since time only runs while hunting, save **Powerful** for real farming sessions; use **Basic** to test.
- Skillboost and protection don't add rarity or enter the Forge — they're a separate layer on top of rarity attributes.

---

## Notes for my Druid + Paladin build

- **Druid (caster) weapon (rod):** elemental damage imbuements (Frost/Venom/Reap etc.) convert only the **basic hit**, not spells — so on a pure spellcaster their value is limited to the wand/rod auto-shot. More valuable: **Epiphany** (+magic level → stronger spells) if the rod accepts it, and **Void** (mana leech) to sustain casting. **Vampirism** on the Druid feeds Gift-of-Life-style sustain.
- **Paladin (distance) weapon (bow/crossbow):** this is where imbuements shine — shots are basic attacks. Stack **Strike** (crit dmg + crit chance), **Vampirism** (life leech), and **one** elemental damage imbuement (Frost/Scorch/etc.) matched to the hunt. **Precision** skillboost (+distance) directly raises shot damage.
- **Armor/shield (both chars):** apply elemental **protection** imbuements matched to the hunt's damage type — critical since neither char tanks and armor doesn't stop magic. Match to whichever element the current boss/hunt deals.
- **Shield (Paladin — verified in-game):** the Paladin **can** equip a shield despite the wiki claiming Knight-only (see [08-equipamentos.md](./08-equipamentos.md#armor-and-shield)). That makes **`Blockade`** (+1/+2/+4 shielding) a real Paladin option, and adds a free extra slot for an elemental **protection** imbuement — a different element than the armor's, to cover two damage types at once. Only worth Powerful `Blockade` if the Paladin's shielding skill actually trains at a usable rate (untested).
- **Swiftness** helps both kite (they're ranged and reposition to avoid being cornered).
- **Cost discipline:** 24h of *active hunt time* per imbuement. Use Basic to test hunts/bosses; reserve Powerful for sustained farm sessions on your main pieces.
