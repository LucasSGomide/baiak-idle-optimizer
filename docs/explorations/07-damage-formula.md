# 07 — The damage formula

**Depends on:** R10, R08 · **Verdict:** partly solved — resistance proven exactly, base roll blocked on data · **Estimate:** 5

**Verdict: partly solved, 2026-07-30.** The client bundle is a confirmed dead end and stays one. The
empirical route works: resistance is now **proven exactly** against 7,179 recorded hits, and the
damage sources are separated. What remains blocked is the *base roll* — not for lack of method, but
because no capture in the database has exact character stats attached to it.

This unblocks the resistance half of roadmap 10 task 05 and 06 today. It does not yet unblock a
damage-per-point ranking.

## Context
- Roadmap 10's marginal ladder and 06's respec projection both need to answer "what is one more
  talent point worth", and both carry the same blocker: how atk, skill, attribute percentages and
  resistances combine is undocumented. Doc 08 shares it.
- A confidently wrong ranking is worse than an openly uncertain one — 34 unspent points across the
  party get spent on whatever the ladder says, and a respec costs gold.

## What was ruled out, and stays ruled out

**The client bundle does not contain the damage roll.** Already established in
[`docs/knowledge-base/wiki/09-api-trpc.md`](../knowledge-base/wiki/09-api-trpc.md) and re-confirmed here:

> Combat is server-authoritative. During active hunting there are **zero combat-related HTTP
> requests** — every damage number arrives over the WebSocket. The client bundle aggregates stats
> for display but contains **no damage roll**; `onslaught`, `execute` and `critChance` are defined
> and summed for the UI, never consumed in a formula.

Re-extracting the bundle after a deploy will not change this. It is a server-authoritative game;
the number arrives already rolled. **Do not spend another session on the bundle.**

**The wiki does not state it either.** `docs/knowledge-base/wiki/04-vocacoes.md` gives the HP/mana formulas
(`Max HP = 100 + (HP/level) × level`) and says only that combat "follows classic Tibia", which is a
lead for the *shape* of the formula, not the formula. No wiki page carries a damage expression.

## What was proven

### 1. Resistance is exactly multiplicative

```
dealt = floor(base × (1 − resist / 100))
```

Tested by normalising every non-crit `dealt` hit by its target's resistance and checking whether the
per-monster distributions collapse onto one range. They do:

| Character / element | Monster | Resist | Raw range | Normalised range |
|---|---|---:|---|---|
| druid / earth | Betrayed Wraith | 0 | 1763–2283 | 1763.0–2283.0 |
| druid / earth | Orclops Doomhauler | 30 | 117–1495 | 167.1–2135.7 |
| druid / earth | **Dark Torturer** | **90** | **175–227** | **1750.0–2270.0** |
| druid / death | Betrayed Wraith | 0 | 174–222 | 174.0–222.0 |
| druid / death | Dark Torturer | 10 | 156–200 | 173.3–222.2 |
| paladin / holy | Lost Soul | −25 | 340–1286 | 272.0–1028.8 |
| paladin / holy | Dark Torturer | −10 | 295–1131 | 268.2–1028.2 |
| paladin / holy | Orclops Ravager | 50 | 130–500 | 260.0–1000.0 |

A monster resisting 90% collapses onto the same range as one resisting 0% — a 10× scaling recovered
to within 0.7%. Normalised spread across monsters: **0.1% (druid/death), 0.7% (knight/fire), 3.2%
(paladin/holy)**. The residual is sample size, not model error: the low-`n` monsters simply never
roll their true maximum.

Negative resistance is a real amplifier and is **never clamped** — Lost Soul at −25 takes 1.25×.
`packages/api`'s `TargetContext` already carries resistances unclamped, which is now vindicated.

### 2. Damage sources separate cleanly, and there are four of them

Attributing each hit to the most recent cast by the same character (400 ms window) splits every
character's output into distinct populations:

| Source | Example | Signature |
|---|---|---|
| Auto-attack | knight melee, paladin distance | burst = 1.00, no cast in window |
| Single-target spell | `exori dir san` (holy, 260–426 normalised) | burst ≈ 1, follows a cast |
| Area spell | `exevo gran mas tera` (earth, 1647–2136) | burst 6.0–6.3 — hits the whole wave at one instant |
| **Weapon element proc** | knight fire, druid earth/death | burst = 1.00, **range independent of which spell was cast** |

The fourth is the one that would have been misread. The knight's fire damage and the druid's
earth/death damage are not spells at all — they come from the weapon's `element` block:

```json
"fire sword":       {"atk": 35, "element": {"type": "fire",  "atk": 11}}
"springsprout rod": {"wandMin": 56, "wandMax": 74, "element": {"type": "earth", "atk": 74}}
"underworld rod":   {"wandMin": 56, "wandMax": 74, "element": {"type": "death", "atk": 74}}
```

**The two rods are the natural experiment.** They are statistically identical — same `wandMin`,
same `wandMax`, same `element.atk` — and differ only in element. The druid swapped one for the
other between the two snapshots, and the measured auto-attack ranges track that exactly:

| Rod | Element | Normalised range |
|---|---|---|
| springsprout rod | earth | 168.0 – 214.3 |
| underworld rod | death | 173.3 – 222.2 |

The small gap is the druid's own modifiers (`dmg_earth` 3.0% + `earthDamage` 0.5% vs `deathDamage`
1.5%) plus ~10 levels gained between captures. Nothing else moved.

### 3. The modifier vector is already flattened and available

`snapshot_stat` (roadmap 03) already stores exactly the terms a formula needs, per source:

```
paladin lvl 250   atk 120 (item_base) · atkPct 8.0 (talent) · dmg_holy 20.3 (talent)
                  spellDmgPct 6.0 (talent) · holyDamage 1.0 (rarity) · critChance 1.7
druid   lvl 222   element.atk 74 (item_base) · spellDmgPct 23.5 (talent) · dmg_ice 4.0
```

No new ingestion is needed to fit. The inputs are in the database today.

## Why the base roll is still blocked

Fitting `base = f(level, skill, weapon atk, modifiers)` needs the character's **exact** stats at the
moment of each hit. The database has 4 captures and 6 snapshots, and only **capture 1** (00:48:04)
sits close enough to a snapshot (00:47:35) to have trustworthy stats. Captures 2–4 fall in a
19-hour gap during which the paladin went 250 → 261, the knight 140 → 169 and the druid 222 → 235.
Their exact level at capture time is unrecoverable: the socket's `levelup` frame carries only
`memberId`, never the new level, so the ingested `levelup_event.level` is null.

That leaves one usable calibration point per character — not enough to separate a level term from a
skill term from a flat term, all of which move together as a character plays.

## What would close it

Three captures, designed rather than incidental. Each needs a **snapshot taken immediately before
and after** so the stats are exact.

1. **One variable at a time.** Same character, same hunt, same gear, ~10 minutes; then change
   *only* the weapon (a rod swap is ideal — the two rods above differ in nothing but element) and
   repeat. Isolates the weapon term with level and skill held still.
2. **A level boundary.** Capture across a level-up in a single window. The knight already did this
   once accidentally (capture 1, 00:49:16). Deliberately catching two or three isolates the level
   coefficient exactly, since gear and skill cannot move in that instant.
3. **A single-spell rotation.** Slot exactly one attack spell and nothing else, so every hit in the
   window belongs to one known formula. The 400 ms cast-attribution window is unreliable in dense
   captures — the paladin's auto-attacks get attributed to `exevo mas san` when casts overlap — and
   a one-spell rotation removes the ambiguity entirely instead of modelling it.

A fourth, cheaper option worth trying first: **a low-level character on a zero-resist monster**.
Small numbers expose additive constants that vanish into rounding at level 250.

## What to do in the code meanwhile

- **Ship the resistance law.** It is proven and belongs in the domain now — it is the whole of
  "which element should I be doing against this target", which is most of a gear/imbuement decision.
- **Do not ship a damage-per-point ladder.** Rank talent points by the stat delta they buy, name the
  combination rule in `unverifiedFields`, and leave the objective's absolute number undefined rather
  than fabricated — the mechanism doc 06 already established for `expectedFightDurationMs`.
- Roadmap 10 task 05 should be re-scoped along that line before it is implemented.

## References
- `docs/knowledge-base/wiki/09-api-trpc.md` — the bundle finding, verified 2026-07-24.
- `docs/knowledge-base/wiki/04-vocacoes.md` — HP/mana formulas; "follows classic Tibia" is the shape lead.
- `tools/socket-capture/internals.md` — the `combatlog` schema every number here came from.
- `data/items.json` — weapon `element` blocks and `wandMin`/`wandMax`.
- Analysis was run against the local database: 7,179 `dealt` events across 4 captures, 3 characters.
