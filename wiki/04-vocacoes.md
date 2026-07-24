# Vocações (Vocations)

> Source: https://baiakidle.com/#/wiki/vocacoes
> Scraped: 2026-07-24 · Focus: Elder Druid + Royal Paladin optimization

Each vocation defines your combat role, how you gain HP/mana, and which spells/weapons you use. Formulas follow classic Tibia.

## Comparison
| Vocation | HP/level | Mana/level | Role | Starting weapon |
|----------|----------|------------|------|-----------------|
| Knight | 15 | 5 | Tank (melee) | hand axe |
| Paladin | 10 | 15 | Shooter (distance) | bow |
| Sorcerer | 5 | 30 | Shooter (magic) | wand of vortex |
| Druid | 5 | 30 | Shooter (magic/healing) | snakebite rod |
| Monk | 13 | 8 | Tank (fist) | light jo staff |

**Stat formulas:**
- Max HP = 100 + (HP/level) × level
- Max Mana = 50 + (mana/level) × level
- Example: Knight lvl 100 = 1,600 HP / 550 mana. Sorcerer lvl 100 = 600 HP / 3,050 mana.

## Roles
- **Tank:** Knight, Monk — stand in the middle, absorb damage, taunt (Knight yells `exeta res` to pull aggro). ~~Only the Knight gains/uses a shield (starting wooden shield).~~ Monk uses a two-handed fist weapon, no shield slot.

> **🔴 WIKI ERROR — corrected by in-game testing (2026-07-24).** The struck-through claim above is the site's original wording. **The Paladin can also equip a shield** (`spear + shield` verified working). The same false claim appears on the Equipamentos page — see [08-equipamentos.md](./08-equipamentos.md#armor-and-shield). Only the Monk's lack of a shield slot is believed correct.
- **Shooter:** Paladin — keeps distance, attacks from afar, repositions to avoid being cornered; kites when a monster closes in.
- **Caster:** Sorcerer, Druid — same ranged/kite playstyle.

In an ideal party, the tank holds the front line and shooters pour damage from behind.

**Damage reduction by role:** Knight, Monk, and **Druid** take **10% less damage** from any blow — internal tank/support bonus (Druid counts as support). **Paladin and Sorcerer take full damage.**

## Magic Level and Skill
Each vocation raises Magic Level (spell power) and weapon skills at different rates:
- **Sorcerer/Druid** train magic fast → higher magic damage.
- **Knight/Monk** train weapon skills fast → higher physical damage.
- **Paladin** trains distance fast → better with bow/crossbow.

## Promotion
From level 20, promote your vocation for **20,000 gold** (once). Promotion:
- Multiplies regeneration by **1.5×** (HP/mana come back faster).
- Unlocks spells marked as **promo** (the strongest end-game spells).

Promoted names: **Elite Knight, Royal Paladin, Master Sorcerer, Elder Druid, Exalted Monk.**

**Promote early** — 20k gold is cheap vs the gain: 1.5× regen = fewer potions, more hunt time.

---

## Notes for my Druid + Paladin build

### Role reality
- **Both are shooters/casters — neither is a tank.** No frontline; both kite. In a duo, there's no dedicated Knight/Monk soaking hits, so survivability leans on kiting, Dodge/Gift of Life (tree), and elemental protection (items + imbuements).
- **Elder Druid = the support anchor:** gets the **10% role damage reduction** (support) AND heals. The Druid should carry party sustain (healing spells, Spell Healing gear) and soak the risky moments.
- **Royal Paladin = the DPS carry:** takes **full damage** (no role reduction), so must kite disciplined and lean on gear/tree for survival (elemental protect, Life Leech, Dodge). Rewards: fast distance skill training + double-shot (Precision) / Culling Shot from the tree.
  - **Shield slot is available** (verified in-game, contra the wiki) — a `spear + shield` loadout gives the Paladin an extra attribute/imbuement slot and flat defense for **zero talent points**. This is the cheapest fix for "the Paladin dies before the Druid," since the Paladin also lacks Magic Shield (see [07-magias.md](./07-magias.md)).

### Stat implications (both lvl-based)
- **Druid:** 5 HP / 30 mana per level → glass but huge mana pool (lvl 100 ≈ 600 HP / 3,050 mana). Fragile — protect via role reduction + healing + kiting. Mana is abundant, so lean into high-cost spells; still stack Max Mana / Mana Leech / MP Regen for uptime.
- **Paladin:** 10 HP / 15 mana per level → tankier than Druid but no role reduction, so effectively the more exposed of the two. Prioritize Max HP, Life Leech, and elemental protects to stay alive while dealing damage.

### Promotion (already my classes)
- **Elder Druid** and **Royal Paladin** are the promoted forms — confirm both are promoted (20k gold each) to unlock promo spells + 1.5× regen. Non-negotiable for efficiency.

### Training focus
- **Druid:** grind Magic Level (fast for Druid) → scales all spell damage and healing.
- **Paladin:** grind Distance skill (fast for Paladin) → scales bow/crossbow shots.

### Synergy summary
Druid = AoE + heals + damage-reduced support that keeps the duo alive; Paladin = single-target/double-shot burst DPS. Gear the Druid for spell power + party sustain (Spell Damage, Spell Healing, Epiphany/magic level), and the Paladin for crit/attack-speed distance DPS (Strike, Precision, Vampirism) — both wearing element-matched Protect gear since neither can tank.
