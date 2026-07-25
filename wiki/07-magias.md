# Magias e Rotação (Spells & Rotation)

> Source: https://baiakidle.com/#/wiki/magias
> Scraped: 2026-07-24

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

## A spell's element comes from its words

The client derives damage element by pattern-matching the incantation, in this order:

| Fragment | Element | | Fragment | Element |
|---|---|---|---|---|
| `san` | holy | | `vis` | energy |
| `flam` | fire | | `mort` | death |
| `frigo` | ice | | `exura` | healing |
| `tera` | earth | | *no match* | **physical** |

This is worth checking before investing in an element, because the naming is not always intuitive:
**`exori con` and `exori gran con` (Ethereal Spear) contain none of the fragments and are therefore
`physical`**, not holy — so a Paladin's kit is split across two elements rather than being uniformly
holy. Boosting `Holy Damage` buffs only the `san` spells.

The same test resolves any spell: read the words, not the flavour.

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

## What this means for a build

### Every vocation casts — including the Paladin

The page states it outright: the Paladin *"precisa ter magias escolhidas nos slots de rotação"*. A
Royal Paladin has four spells (Ethereal Spear 23, Divine Caldera 50, Salvation 60, Divine Barrage 70)
and all of them run from the same rotation bar the casters use.

This is the single most commonly mis-assumed mechanic in the game's build discussion, because
"Paladin = distance = basic attacks" is the Tibia intuition. It is wrong here: `Spell Damage` and the
holy branch of the Paladin talent tree are live, not dead weight.

### What a spell scales on is the vocation's own skill, not Magic Level

| Vocation | Spells scale on |
|---|---|
| Knight, Monk | weapon skill (melee / fist) |
| Paladin | **distance skill** |
| Sorcerer, Druid | Magic Level |

The consequence is that a Paladin has **no split-stat problem**: distance skill feeds the auto-attack
*and* all four spells, so a damage/spell hybrid costs nothing. `Precision` (+distance) is therefore a
whole-kit imbuement for a Paladin, while `Epiphany` (+magic level) does nothing for one and is a
caster-only priority.

### Four rotation slots is a real constraint

You cannot slot everything. The general shape that works: **one area spell with a `≥N` mob minimum**
(so it doesn't burn mana on singles) **plus one strike spell** for single targets, leaving the rest to
taste. Healing is *not* a rotation slot — it is configured separately in the Helper and fires on its
own 1s group, independent of the attack group.

Watch for name collisions between spells and talent nodes: *Wrath of Nature*, for instance, is both a
Druid earth spell and a Druid tree notable.

### Casting has a mana cost that scales with the rotation

A character with four spells on a 2s attack-group cooldown draws real mana, which changes how
`Max Mana` / `Mana Leech` / `Void` rate for vocations that were previously treated as mana-irrelevant.
A Paladin gets 15 mana/level against a caster's 30 — enough to matter once the rotation is full.

### Survivability is asymmetric by vocation, structurally

Two separate mechanics decide how hard a character is to keep alive, and they stack:

| | Role damage reduction | Magic Shield |
|---|---|---|
| Knight, Monk | 10% (tank) | ❌ |
| Druid | 10% (support) | ✅ `utamo vita` |
| **Paladin, Sorcerer** | **none** | Paladin ❌ · Sorcerer ✅ |

A **Royal Paladin has neither** — the only vocation in that position. When a Paladin dies faster than
a Druid in the same party, that is the explanation, not a gearing accident. Its compensation has to
come from elsewhere: its own strong heal (Salvation, lvl 60), life leech, elemental absorption, and
paid healing runes.

### Runes are the vocation-agnostic escape hatch

**Any** vocation can select `Ultimate Healing Rune` (lvl 24) in the Helper's heal selector. It costs
gold per use, but it is a survivability layer available immediately to a fragile character, with no
respec and no gear. Attack runes work the same way — they buy an element you don't otherwise have,
at a per-cast gold cost that shows up in the Supply Analyser.
