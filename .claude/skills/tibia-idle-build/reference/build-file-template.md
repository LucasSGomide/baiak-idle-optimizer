# Build file template

Copy this structure. Every `<...>` is a placeholder. Sections marked **(required)** must not be dropped —
they are the ones that caught real errors.

---

```markdown
# <Vocation> — Level <N> — <Concept name>

> Import code (paste into "Carregar de um código"):

​```
BT1-<V><N>-<payload>
​```

> ⚠️ Code generated from the documented format in [05-build-simulator](../wiki/05-build-simulator-paladin-druid.md#import--export--build-code-format-reverse-engineered--verified).
> **Paste it into the simulator and confirm it reads <N>/<N> before spending gold on a respec.**

- **Vocation:** <...> · **Level:** <N> (<N> talent points, all spent)
- **Goal:** <one line>
- **Context:** <duo partner, what this replaces>
- **Loadout:** <weapon + offhand, and why — e.g. spear (atk 25) not bow (atk 0)>
- **Current skills:** <distance 86 · shielding 79 — the numbers the ratings assume>

## Why this build exists          (required when replacing an earlier build)

<Numbered list of the findings that changed the picture. Cite the wiki file for each.
This is the section that stops a corrected mistake from being re-made.>

## Allocation (<N>/<N>)

| Node | Rank | Cost | Effect | Purpose |
|---|---|---|---|---|
| **<Notable>** | ★ notable | 50 | <effect> | <why> |
| <Small> | <r> | <cost> | <effect> | <why> |

**Net:** <stat totals — copy from `buildcode.py encode` output, do not hand-sum>

**Damage split:** roughly ~X% damage / ~Y% sustain / ~Z% gateways.

## Rationale

<Bullets. Each one should answer "why not the obvious alternative?" — the notable you
skipped, the cheaper node you took instead, the stat you deliberately zeroed.
Include the per-point comparison that decided it.>

## Rotation & Helper setup          (required for any vocation that casts)

| Slot | Spell | Setting |
|---|---|---|
| 1 | <heal> | trigger above/below the 70% default |
| 2 | <area> | `≥N` mob minimum |
| 3 | <area/strike> | |
| 4 | <strike> | |

<Note that no spell slotted = no casting, and that heal/attack groups are independent.>

## Rarity Attribute Tier List

> Tiering assumes <loadout> and <crit chance / element / other conditions>.
> **Known unknown:** <what could shift the ordering>

| Tier | Attribute | Per level | Why |
|---|---|---|---|
| **S** | <attr> | +X% | <value per point at this character's stats> |
| ... | | | |
| **F** | <attr> | +X% | <why it's dead> |

**Forge discipline:** <concrete comparison — a Rare with the right 2 rolls vs an Epic with the wrong 3>

**Roll priority by slot:** <which slots carry damage attrs vs defensive attrs>

## Imbuement Priority by Slot

> Basic 7,500g · Intricate 60,000g · Powerful 250,000g · 24h of **hunt time** (pauses in town).
> Slot count and accepted categories are decided by the item.

| Slot | 1st | 2nd | 3rd | Notes |
|---|---|---|---|---|
| **<Weapon>** | | | | |
| **<Offhand>** | | | | |
| Helmet / Armor / Legs | | | | |
| Boots | | | | |
| Amulet / ring | | | | |

**One imbuement per item** — the same imbuement can't fill two slots of one item.

**Protection cheat-sheet:** Dragon Hide = fire · Quara Scale = ice · Cloud Fabric = energy ·
Snake Skin = earth · Demon Presence = holy · Lich Shroud = death (weaker: 2/5/10%).

**Cost discipline:** <which imbuements justify Powerful permanently vs Basic while scouting>

## Respec triggers (respec cost: 1,000 + 200 × points spent)

1. **<condition>:** <what to change>
2. **~Level <N>+:** <node that comes into budget>

## Open questions worth testing          (required)

- <Anything the ratings assume but the wiki doesn't confirm.>
- <Name the test, not just the doubt: "compare a Weapon Attack roll on spear vs bow".>
```

---

## Notes on filling it in

- **"Net:" comes from the script.** `buildcode.py encode` prints summed totals; paste those.
- **Don't pad the rationale.** Each bullet should kill an alternative. If it doesn't, cut it.
- **Open questions are not a hedge** — they're the respec triggers of the next revision. An honest
  one ("the auto-attack vs spell damage ratio is undocumented") is more useful than a confident
  number that turns out wrong.
- **Skip sections that don't apply.** A non-casting build has no rotation table. But if a vocation
  *can* cast and the build ignores it, say why in the rationale.
