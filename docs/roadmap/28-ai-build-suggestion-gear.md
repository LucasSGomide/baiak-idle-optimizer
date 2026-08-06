# 28 — AI build suggestion: gear

**Depends on:** 08, 24 · **Status:** not-started · **Estimate:** 6

## Context
- The gear section of the AI build suggester: given the hunt, the goal and the character's level and
  vocation, propose what to equip per slot and why.
- The search is not the hard part — doc 08 does that, filtering 9,760 items down by slot, vocation and
  level and scoring candidates against the target context. The hard part is the judgement doc 08
  cannot encode: which trade-off is right when a weapon wins on raw damage and loses on the element
  the hunt resists, or when the best item is one the player will never own.
- So the division is the same as every other section: doc 08 produces ranked, legal candidates; the
  model chooses among them and explains. It never names an item that was not in the candidate set,
  which is what stops it inventing plausible gear.
- Weapon, shield and ammo are coupled and must be chosen jointly — a two-handed weapon blocks the
  shield slot, and a bow with the wrong ammo does nothing.

## Technical Details:
- **Back-end** — a `gear` section on doc 24's envelope: a chosen item per slot with the delta against
  what is currently equipped, and the rationale per choice.
- **Back-end** — the prompt's stable prefix carries doc 08's **filtered candidate set** — never the
  full catalog — with each candidate's base stats, `absorb`, `skills`, imbuement capacity and score.
  The volatile suffix carries the currently equipped set, the target context and the goal.
- **Back-end** — the model chooses from candidate ids. A returned id outside the candidate set, or a
  loadout that violates the two-handed or ammo-compatibility rules, is rejected and fed back through
  doc 24's retry loop.
- **Back-end** — the response distinguishes **owned** from **hypothetical** recommendations. Doc 08's
  blocker is that inventory exposure is unverified; until it is, a recommendation the player cannot act
  on must be labelled rather than presented as a plan.
- **Back-end** — rarity-attribute guidance rides along: which of the 32 attributes to reroll for, given
  what the snapshot already stacks.
- **Front-end** — a gear panel on doc 24's page: current versus recommended per slot, the per-stat
  delta, and the reason.
- **Database** — none; candidates are computed per request by doc 08.
- **Dependencies** — none beyond docs 08 and 24.
- **Seeders** — none.

### Technical References:
- `docs/roadmap/08-gear-planner.md` — the candidate search and scoring this section consumes. Its
  solver is shared with doc 09, so item and imbuement choice are two panels over one search.
- `items.json` field coverage: `slot` 1,688 · `vocs` 1,247 · `def` 1,223 · `level` 1,029 · `atk` 687 ·
  `skills` 639 · `absorb` 561 · `imb` 713 · `augments` 151 · `elementalBond` 37.
- Slots: weapon 813 · armor 191 · helmet 164 · shield 145 · legs 91 · boots 90 · amulet 106 · ring 63 ·
  ammo 22 · trinket 3.
- **Bow and crossbow have atk 0** — all shot damage comes from the ammo (`docs/knowledge-base/wiki/08`). The spear carries
  its own atk 25. Wands and rods use neither atk nor weapon skill; they roll their own damage scaled by
  magic level. A model reasoning from `atk` alone gets ranged weapons exactly backwards.
- `elementalBond` ties a weapon to one element and interacts directly with the hunt's resistances —
  this is where doc 26's ranking and this section have to agree.
- `absorb` is per-element flat percentage, e.g. `silver amulet {earth: 10}`, `falcon battleaxe
  {energy: 12}`.
- Protection sources stack **multiplicatively** (`docs/knowledge-base/wiki/01`); additive scoring overstates stacked
  resistances.
- Rarity attributes are per-level: `Crit Chance 0.35%`, `Crit Damage 1.5%`, `Attack Speed 0.5%`,
  `Armor 1.0` flat, `Protect All 0.17%`. Tiers 0–5 (Common → Mythical); the forge success formula is
  in `docs/knowledge-base/wiki/01`.
- `augments` boost named spells, coupling this section to doc 27.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.**
- How large the candidate set can be before the prompt stops being economical — a few hundred items
  with full stats is a big stable prefix even cached. Doc 08's per-slot top-N may need to be the
  prompt's unit rather than the whole filtered set.
- Whether this section may contradict doc 26's resistance ranking when a weapon's `elementalBond`
  argues otherwise, or whether one is authoritative.

## Blockers:
- **Whether the game API exposes inventory is unverified** (doc 08). Without it this section can only
  recommend items the player may not own, and every recommendation must be labelled hypothetical.
- Imbuement effect values are not seeded until doc 23, so the imbuement term in doc 08's score is
  missing and this section's choices will shift once it lands.
- The damage formula is undocumented (shared with docs 08 and 10).
