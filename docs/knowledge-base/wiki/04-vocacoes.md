# Vocações (Vocations)

> Source: https://baiakidle.com/#/wiki/vocacoes
> Scraped: 2026-07-24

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

## How durable each vocation actually is

The comparison table's HP/level column is only one of **three** stacking mechanics, and it is the
least important of them. The full picture:

| Vocation | HP/level | Role reduction | Magic Shield | Net |
|---|---:|---|---|---|
| Knight | 15 | 10% (tank) | ❌ | Most durable by a wide margin |
| Monk | 13 | 10% (tank) | ❌ | Close second |
| Druid | 5 | **10% (support)** | ✅ | Paper HP, but two mitigations on top |
| Sorcerer | 5 | none | ✅ | Paper HP, one mitigation |
| **Paladin** | 10 | **none** | **❌** | **The only vocation with neither** |

**The Paladin is the outlier.** It has more raw HP than a caster and is nonetheless the harder of the
two to keep alive, because a Druid's 5 HP/level is backed by a 10% flat reduction *and* a mana pool
six times larger that `utamo vita` converts into an HP buffer. A Paladin has a bigger number and
nothing behind it.

The practical consequence: **a Paladin has to buy survivability that other vocations are given.** Its
compensation is its own strong heal, life leech, elemental protection from gear and imbuements, the
shield slot (see [Equipamentos](./08-equipamentos.md#armor-and-shield)), and disciplined kiting. None
of that is optional, and in a party the healer's attention goes there first.

### Stat growth is level-driven, so levels are gear

Max HP = `100 + (HP/level) × level`, Max Mana = `50 + (mana/level) × level`. Both are pure functions
of level with no gear or tree input other than percentage multipliers on top — so `Max HP` / `Max
Mana` attributes are worth more the higher the level, and a caster's mana pool is effectively free
and enormous (a level-100 Sorcerer has 3,050 mana against a Knight's 550).

### Train the skill the vocation trains fast

Each vocation gains one skill quickly, and that skill scales both its basic attack **and** its spells
(see [Magias](./07-magias.md)). There is no split-stat dilemma in this game: Magic Level for
Sorcerer/Druid, distance for Paladin, weapon skill for Knight/Monk. Skillboost imbuements target
exactly this.

### Promote as soon as you can afford it

20,000 gold, once, from level 20. It buys **1.5× regeneration** — meaning fewer potions and longer
hunts, which pays for itself quickly — and unlocks the `promo` spells, which are the strongest in
each vocation's kit. There is no reason to delay it.
