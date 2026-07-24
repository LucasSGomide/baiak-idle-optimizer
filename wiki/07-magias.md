# Magias e Rotação (Spells & Rotation)

> Source: https://baiakidle.com/#/wiki/magias
> Scraped: 2026-07-24 · Focus: Elder Druid + Royal Paladin optimization

The character casts **by itself**, following a priority logic. Your job is to pick which spells enter the rotation and tune the triggers.

## How the auto-rotation decides

Every instant the combat "brain" checks, **in this order**:

1. **Magic Shield** (Sorcerer/Druid only, if enabled) — activates before anything else, in its own group that does **not** delay healing or attacking.
2. **Healing** — fires when HP drops below your trigger (**default 70%**, configurable in the Helper). The Druid can also heal allies with `exura sio`.
3. **Attack** — casts the spells you put in the rotation bar (**up to 4 slots**), in priority order.
   - **Area/wave** spells fire from **1 monster** in radius. To save mana, set a minimum mob count per spell (the `≥N` on the rotation icon).
   - **Strike** spells require a target in range and in line of sight.

> **No spell in the rotation = the character does NOT cast** (it still auto-attacks).
> **Sorcerer, Druid AND Paladin must have spells slotted.** Leave one area + one strike spell to cover packs and single targets.

## Cooldowns

| Group | Cooldown |
|---|---|
| Attack group | 2s |
| Heal group | 1s |
| Support group | 2s |

- Heal and attack are **independent** — they can fire on the same instant.
- Each spell also has its **own individual cooldown** on top of the group.
- Potions share a **1s exhaust** between HP and mana.

Words (e.g. `exori mas`) appear in orange above the character, and **spending mana trains Magic Level**.

## Runes (any vocation)

Beyond spells, runes are usable by **any vocation** — but cost **gold per cast** (counted in the Supply Analyser).

| Rune | Level | | Rune | Level |
|---|---|---|---|---|
| Sudden Death | 45 | | Fireball | 27 |
| Explosion | 31 | | Holy Missile | 27 |
| Avalanche | 30 | | Heavy Magic Missile | 25 |
| Great Fireball | 30 | | Stalagmite | 24 |
| Stone Shower | 28 | | Ultimate Healing Rune | 24 |
| Thunderstorm | 28 | | Light Magic Missile | 15 |
| Icicle | 28 | | Intense Healing Rune | 15 |
| | | | Lightest Missile | 1 |
| | | | Light Stone Shower | 1 |

Healing runes (Intense/Ultimate Healing Rune) are chosen in the Helper's heal selector, and **only cost gold when you explicitly select them** — automatic healing uses spells only.

## Spell highlights by vocation

Each vocation unlocks **15+ spells** by level. Highlights:

### Knight (physical — uses skill + atk)
| Spell | Words | Level | Type |
|---|---|---|---|
| Brutal Strike | exori ico | 16 | strike |
| Groundshaker | exori mas | 33 | area (r3) |
| Fierce Berserk | exori gran | 90 | area |
| Annihilation | exori gran ico | 110 | heavy strike |
| Wound Cleansing | exura ico | 8 | heal |

### Paladin (distance — **uses distance skill**)
| Spell | Words | Level | Type |
|---|---|---|---|
| Ethereal Spear | exori con | 23 | strike |
| Divine Caldera | exevo mas san | 50 | area (r3) |
| Divine Barrage | exori dir san | 70 | area |
| Salvation | exura gran san | 60 | **strong heal** |

### Sorcerer (magic — uses Magic Level)
| Spell | Words | Level | Type |
|---|---|---|---|
| Energy Strike | exori vis | 12 | strike |
| Great Energy Beam | exevo gran vis lux | 29 | area |
| Rage of the Skies | exevo gran mas vis | 55 | huge area (r6) |
| Hell's Core | exevo gran mas flam | 60 | area (r5) |
| Ultimate Healing | exura vita | 30 | heal |

### Druid (magic + ally healing)
| Spell | Words | Level | Type |
|---|---|---|---|
| Terra Strike | exori tera | 13 | strike |
| Wrath of Nature | exevo gran mas tera | 55 | huge area (r6) |
| Eternal Winter | exevo gran mas frigo | 60 | area (r5) |
| Mass Healing | exura gran mas res | 36 | heals one ally |
| Heal Friend | exura sio | 18 | heals ally |

### Monk (fist)
| Spell | Words | Level | Type |
|---|---|---|---|
| Double Jab | exori pug | 14 | strike |
| Flurry of Blows | exori mas pug | 35 | area (cone) |
| Thousand Fist Blows | exori mas amp pug | 120 | area (r3) |
| Spirit Mend | exura gran tio | 80 | heal |

## Magic Shield (Sorcerer/Druid only)

`utamo vita` — from **level 14**, costs 50 mana, creates a shield that absorbs damage **into mana before it touches HP**, lasting **180 seconds**. This is what lets low-HP casters survive heavy hunts.

**Paladin cannot use Magic Shield.**

---

## Notes for my Druid + Paladin build

### ⚠️ Corrects a prior assumption: the Paladin absolutely casts

`wiki/06-build-analysis-paladin-druid.md` and the RP build file assumed `spellDmgPct` does nothing for a Paladin. **That is wrong.** The page states outright that Paladin *"precisa ter magias escolhidas nos slots de rotação"* and lists four Paladin spells. At level 165 the Royal Paladin has **all** of them unlocked:

- **Ethereal Spear** (23) — single-target strike
- **Divine Caldera** (50) — area r3
- **Divine Barrage** (70) — area
- **Salvation** (60) — strong self-heal

This means the entire holy/spell branch of the Paladin tree (`Divine Caldera` notable, `Blessed Ammunition`, `Sanctify`, `Crusader`, `Divine Grenade`, `Avatar of Light`) is **live**, not dead weight. Every Paladin spell is `san` (holy) except Ethereal Spear.

### Paladin spells scale on distance skill, not Magic Level
The page labels Paladin *"distância, usa skill distance"*. So `Precision` (+distance imbuement) and distance skill training boost **both** the auto-shot **and** the spells — one stat feeds the whole kit. `Epiphany` (+magic level) is a **Druid-only** imbuement priority; it does nothing meaningful for a Paladin.

### Salvation is an unused survivability lever
The Paladin has a **strong self-heal at level 60** that the auto-rotation will fire at the HP trigger. If the Paladin is dying, check whether Salvation is actually slotted and whether the heal trigger is still at the 70% default — raising it buys reaction time on a character with no role damage reduction. **This may be a settings fix, not a build fix.**

### Rotation slots are a real build decision
Only **4 rotation slots**. For the duo:
- **Paladin:** Salvation (heal) + Ethereal Spear (single target) + Divine Caldera or Divine Barrage (area, with a `≥N` mob minimum so it doesn't waste mana on singles).
- **Druid:** heal + Terra Strike/Eternal Winter/Wrath of Nature depending on the ice-vs-earth decision (see the ED build's respec trigger 1). Note **Wrath of Nature is both a spell (earth, r6) and a tree notable** — don't confuse them.

### Mana matters more than assumed for the Paladin
Paladin gets 15 mana/level (1,525 at lvl 165) and now has three spells plus Salvation competing for it on a 2s attack-group cooldown. `Faith` (mana +1.5%/rank, cost 1, tier 0) and `Spirit Sip` (mana leech) stop being dead nodes. `Void` (mana leech imbuement) becomes genuinely useful on the weapon.

### Magic Shield is Druid-only — the survivability gap is structural
The Druid gets `utamo vita` (damage absorbed into a 30-mana/level pool) **on top of** the 10% support role reduction. The Paladin gets neither. That fully explains "the paladin dies before the druid" — it is not a gearing accident, it is two stacked mechanics the Paladin cannot access. The Paladin's compensation has to come from Salvation, life leech, elemental absorption, and healing-rune backup.

### Runes are a vocation-agnostic escape hatch
Any vocation can use **Ultimate Healing Rune** (lvl 24) — selectable in the Helper's heal selector at a gold cost per use. For a fragile Paladin this is a paid-for survivability layer available *right now*, independent of any tree respec.
