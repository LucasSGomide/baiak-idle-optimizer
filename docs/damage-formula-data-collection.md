# Collecting the data to crack the damage formula

A step-by-step hunting plan. Follow it and we get numbers we can actually fit a formula to; hunt
normally and we get more of what we already have — which is not enough.

**Background:** [`docs/explorations/07-damage-formula.md`](./explorations/07-damage-formula.md) has
the findings so far. The short version: resistance is solved exactly
(`dealt = floor(base × (1 − resist/100))`), the game client provably does not contain the damage
roll, and the base roll is blocked only because no existing capture has exact stats attached.

Total effort: about **3 hours of hunting**, most of it levelling. The measurement windows themselves
are 5 minutes each.

---

## Why the captures we have can't answer it

| Problem | Why it kills the fit |
|---|---|
| Level unknown at capture time | Captures 2–4 sit in a 19-hour gap; the paladin moved 250 → 261. The socket's `levelup` frame carries only `memberId`, never the new level, so we cannot reconstruct it. |
| Every variable moved at once | Level, magic level, gear and talents all changed between captures. Four unknowns, one equation. |
| Several damage sources mixed | Auto-attack, 2–4 spells and a weapon element proc all land in the same window. Attributing hits to casts by timestamp breaks down when casts overlap. |
| Huge numbers hide constants | At level 250 an additive `+8` disappears into rounding. At level 8 it is 30% of the hit. |

Every rule below exists to kill one of those.

---

## The five rules

1. **Snapshot immediately before and immediately after every window.** `make character-snapshot`.
   If the level is the same in both, we know it exactly. This is the single most important rule —
   a window without bracketing snapshots is unusable.
2. **Five-minute windows.** Long enough for 200+ hits, short enough that level and magic level
   rarely move. Set the recorder's box to `5`.
3. **Change exactly one thing between windows.** Weapon *or* level *or* one talent — never two.
4. **Empty the attack rotation.** `docs/knowledge-base/wiki/07` confirms: no spell slotted means the character does not
   cast, but **still auto-attacks**. That leaves one damage source instead of five, which removes
   the attribution problem completely rather than modelling around it.
5. **Wear nothing but the weapon.** No armour, no rings, no imbuements, no rolled-attribute gear.
   That zeroes the modifier vector, so what we measure is the raw formula. Modifiers get added back
   deliberately in Run 7.

---

## The measurement character

**Make a Sorcerer.**

- **It's the only sensible free slot.** The party already runs a knight, a paladin and a druid, and
  it's one character per vocation. Sorcerer and monk are free; the monk fights with fists and has an
  `elementalBond`, which is messier.
- **It has the best weapon ladder in the game for this.** Nine wands of increasing power with an
  otherwise identical shape, several available in *pairs that differ only in element*.
- Wand damage is a single clean `wandMin..wandMax` roll — much easier to read than melee.

> ⚠️ **Check this before levelling: does a low-level character drag the party's hunt access down?**
> `docs/knowledge-base/party.md` notes hunts are gated by the party's limiting level. If adding a level-1 sorcerer gates
> the whole party to level 1, hunt the sorcerer **alone** rather than with the main party. Worth
> five minutes to confirm before committing three hours.

---

## The hunt: Cyclopolis

Single monster type, and three elements at exactly zero resistance.

| Hunt | Min level | Monsters | Why |
|---|---:|---|---|
| **Cyclopolis** | **15** | **Cyclops only** (260 hp) | **The measurement hunt.** One monster = no pool mixture. `physical 0 · fire 0 · ice 0` — fire damage arrives completely unresisted, so measured = base. `energy +25` and `death −10` make it a resistance test bench too. |
| Minotaur | 10 | 4 types | Pre-15 fallback. All four are `energy 0` and `physical 0`. |
| Amazon Camp | 9 | 2 types | Pre-15 fallback. Both `energy 0`. |
| Refiner Cave | 30 | Stonerefiner only (800 hp) | Secondary. Single monster, 800 hp = more hits per kill. `physical −20`, `ice −20` — good for testing that negative resistance really amplifies. |

**Use fire damage at Cyclopolis.** Cyclops resists fire 0%, so the number on the wire *is* the base
roll with no correction needed.

---

## Shopping list

The fire ladder — same weapon shape, four power levels, all unresisted by Cyclops:

| Wand | Level | wandMin | wandMax | element.atk | Gold |
|---|---:|---:|---:|---:|---:|
| Scorcher | 1 | 4 | 8 | 8 | free |
| Wand of dragonbreath | 13 | 13 | 25 | 25 | 200 |
| Wand of draconia | 22 | 23 | 37 | 37 | 1,500 |
| Wand of inferno | 33 | 56 | 74 | 74 | 1,000 |

For the element test — **identical** stats (56/74, element.atk 74), different element only:

| Wand | Level | Element | vs Cyclops | Gold |
|---|---:|---|---|---:|
| Wand of inferno | 33 | fire | 0% | 1,000 |
| Shimmer wand | 40 | energy | +25% | **free** |
| Wand of voodoo | 42 | death | −10% | 4,400 |

Total: **under 8,000 gold.** Trivial against a 20,000 gold promotion.

> **`void wand` is level 1 with 66/82 damage, and free.** If that is genuinely obtainable at level 1
> it is the most valuable single measurement in this whole plan — maximum weapon power at minimum
> level pulls the weapon term and the level term as far apart as they can go. Grab it if you can and
> run Run 3 with it.

---

## The runs

Do them in order. **Do not spend talent points until Run 7** — points can't be un-spent without
paying for a respec, and Runs 1–6 must have a zero modifier vector.

### Runs 1–2 · Level ladder, weapon fixed

Level to 15, buy nothing, keep the **scorcher** equipped the whole time.

| Run | Level | Hunt | Weapon | Changes vs previous |
|---|---:|---|---|---|
| 1 | 15 | Cyclopolis | scorcher | — (baseline) |
| 2 | 25 | Cyclopolis | scorcher | **level only** |

Two levels, same weapon, no gear, no talents → isolates how level enters the formula.

### Runs 3–5 · Weapon ladder, level fixed

Stay at **level 33** and don't level up. Swap wands between windows.

| Run | Level | Weapon | wandMax | Changes vs previous |
|---|---:|---|---:|---|
| 3 | 33 | scorcher | 8 | **weapon only** |
| 4 | 33 | wand of dragonbreath | 25 | **weapon only** |
| 5 | 33 | wand of inferno | 74 | **weapon only** |

Three weapon powers at one fixed level, all fire, all unresisted. **This is the run that cracks the
weapon term** — with level, skill and talents frozen, damage as a function of `wandMin/wandMax` is a
two-point line with a third point to check it.

If you drift a level mid-session, that's fine — the bracketing snapshots record it and I can correct
for it using Runs 1–2. Just note it in the log.

### Run 6 · Element isolation

Level 40+, same hunt, three wands with **identical** stats:

| Run | Weapon | Element | Cyclops resist | Prediction |
|---|---|---|---:|---|
| 6a | wand of inferno | fire | 0% | baseline `B` |
| 6b | shimmer wand | energy | +25% | `0.75 × B` |
| 6c | wand of voodoo | death | −10% | `1.10 × B` |

This does two jobs: it re-confirms the resistance law at fixed everything else, and it tells us
whether the *element itself* carries any hidden weight beyond its resistance. If 6b and 6c land on
prediction, element is purely a resistance lookup and we can stop worrying about it.

### Run 7 · One talent at a time

Now spend points, **one node per window**, re-snapshotting each time.

| Run | Change | What it measures |
|---|---|---|
| 7a | +1 rank in a flat damage node | Whether a talent's % is additive or multiplicative |
| 7b | +4 more ranks in the *same* node | Whether ranks stack linearly |
| 7c | +1 rank in `spellDmgPct` | Whether it applies to auto-attacks at all — **the druid's 23.5% suggests it may not** |

7c matters more than it looks. If `spellDmgPct` doesn't touch auto-attack damage, several of our
existing build assumptions are wrong.

### Run 8 · Gear modifiers

Equip one piece with a single rolled damage attribute; snapshot; run. Then a second piece. This
separates `rarity_attr` contributions from `talent` ones — they're different sources in
`snapshot_stat` but we've never seen them move independently.

---

## Run log

Fill this in as you go. Paste it back to me with the capture ids.

| Run | Date | Capture id | Level before → after | Weapon | Talents spent | Gear | Notes |
|---|---|---|---|---|---|---|---|
| 1 | | | 15 → | scorcher | none | none | |
| 2 | | | 25 → | scorcher | none | none | |
| 3 | | | 33 → | scorcher | none | none | |
| 4 | | | 33 → | dragonbreath | none | none | |
| 5 | | | 33 → | inferno | none | none | |
| 6a | | | 40 → | inferno | none | none | |
| 6b | | | 40 → | shimmer wand | none | none | |
| 6c | | | 40 → | voodoo | none | none | |
| 7a | | | → | inferno | 1 node r1 | none | |
| 7b | | | → | inferno | 1 node r5 | none | |
| 7c | | | → | inferno | + spellDmgPct | none | |
| 8 | | | → | inferno | as 7c | 1 rolled piece | |

**If a run's before/after levels differ, say so in Notes** — I can still use it, I just have to
treat the level as a range instead of a point.

---

## The exact procedure per window

```
1. make character-snapshot          # BEFORE — this is what pins the stats
2. Make the change (weapon / level / talent) — one thing only
3. make character-snapshot          # again, so the change itself is recorded
4. Go to Cyclopolis, confirm the attack rotation is EMPTY
5. Recorder box → 5, press Record
6. Hunt for the full 5 minutes, doing nothing else
7. Recorder closes itself; note the capture id from the console
8. make character-snapshot          # AFTER
9. Write the row in the run log
```

Steps 1 and 8 are the ones that make the difference between usable and unusable data.

---

## What I'll do with it

Per run, I take every non-crit `dealt` hit, divide out the known resistance, and read the min and
max of the resulting distribution — that's the raw `wandMin..wandMax` roll after whatever the game
does to it. Then:

- Runs 3–5 give damage as a function of weapon power at fixed level → **the weapon coefficient**
- Runs 1–2 give it as a function of level at fixed weapon → **the level coefficient**
- Run 6 confirms element is a pure resistance lookup
- Runs 7–8 give the modifier stacking rule (additive vs multiplicative)

With those four, the formula is determined and I can replace the stat-delta ladder in roadmap 10
task 05 with a real damage-per-point ranking.

**Roughly 200+ hits per window** is what makes the max reliable — Cyclops has 260 hp and the hunt
spawns one every 2.8s with 4 alive, so 5 minutes is comfortably enough at any of these levels.

---

## Things that will silently ruin a window

- **A spell left in the rotation.** Mixes a second damage source in and we can't tell which hits are
  which. Check the rotation bar is empty every single time.
- **An imbuement still running.** Adds a modifier that isn't in the snapshot's `element` block.
- **Levelling mid-window.** Not fatal — the brackets catch it — but it turns a point into a range.
  Prefer to level *between* windows.
- **Hunting somewhere else "just for a bit"** during a recording. The window records everything.
- **Forgetting the after-snapshot.** The most common failure, and it costs the whole run.
- **Crit hits.** I filter them out automatically, so don't worry about them — but if the character
  has zero crit chance, so much the better.
