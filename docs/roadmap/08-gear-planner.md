# 08 — Gear planner

**Depends on:** 02, 03, 06 · **Status:** not-started · **Estimate:** 8

## Context
- `items.json` now carries 9,760 items with slot, vocation, level, atk, def, absorb, skills and
  imbuement capacity — enough to answer "what should I equip for this target" as a search rather
  than an argument. The planner scores candidate loadouts against a `TargetContext`, respecting
  vocation and level constraints, and reports the marginal gain of each swap against what is
  currently equipped.

## Technical Details:
- **Back-end** — candidate filtering: `item.slot`, `item.vocs`, `item.level`, `twoHanded` (blocks
  the shield slot), `ammoType` compatibility between weapon and ammo.
- **Back-end** — scoring: item base stats + `absorb` vs the context's incoming damage mix + rolled
  attributes + imbuement potential, evaluated against the selected objective from doc 06.
- **Back-end** — search over ~1,688 slotted items; filter by vocation and level first (that alone
  cuts it to a few hundred), then per-slot greedy with a joint pass over weapon/shield/ammo, which
  are coupled.
- **Back-end** — **the solver is shared with doc 09.** Item choice and imbuement choice cannot be
  optimized independently; they are two UI panels over one search.
- **Back-end** — rarity-attribute guidance: given a snapshot's stat vector, rank which of the 32
  attributes to reroll for, since marginal value depends on what is already stacked.
- **Database** — `owned_item(character_id, item_id, tier, attrs)` if the API exposes inventory;
  otherwise the planner works over the equipped set plus the full catalog as hypotheticals.
- **Database** — no derived tables; results are computed per request and cached by
  `(context hash, snapshot id)`.
- **Front-end** — gear panel: current vs recommended per slot, with the delta per stat and the
  reason.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

### Technical References:
- `items.json` field coverage: `slot` 1,688 · `vocs` 1,247 · `def` 1,223 · `level` 1,029 ·
  `atk` 687 · `skills` 639 · `absorb` 561 · `imb` 713 · `augments` 151 · `elementalBond` 37.
- Slots available: weapon 813 · armor 191 · helmet 164 · shield 145 · legs 91 · boots 90 ·
  amulet 106 · ring 63 · ammo 22 · trinket 3.
- `absorb` is per-element flat percentage, e.g. `silver amulet {earth: 10}`,
  `falcon battleaxe {energy: 12}`.
- **Bow and crossbow have atk 0** — all shot damage comes from the ammo (`docs/knowledge-base/wiki/08`). The spear
  carries its own atk 25. Wands and rods use neither atk nor weapon skill; they roll their own
  damage scaled by magic level.
- `elementalBond` ties a weapon to one element, which interacts directly with target resistances.
- `augments` boost named spells and couple this planner to doc 07.
- Rarity attributes are per-level: `Crit Chance 0.35%`, `Crit Damage 1.5%`, `Attack Speed 0.5%`,
  `Armor 1.0` flat, `Protect All 0.17%`.
- Tiers 0–5 (Common → Mythical); the forge success formula is in `docs/knowledge-base/wiki/01`.
- Protection sources stack **multiplicatively** (`docs/knowledge-base/wiki/01`) — additive scoring will overstate
  stacked resistances.

## Blockers:
- Whether the API exposes the **inventory** (not just equipped items) is unverified; without it the
  planner can only recommend items you may not own.
- Imbuement effect values are not seeded (now owned by doc 23), so the imbuement term in the score is
  missing until then.
- The damage formula itself is not documented — how atk, skill, attribute percentages and
  resistances combine must be fitted against captures or extracted from the bundle.
