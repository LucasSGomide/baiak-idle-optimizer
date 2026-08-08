---
name: tibia-idle-build
description: Create, revise, or audit a Baiak Idle character build — talent tree allocation, import code, rarity-attribute tier lists, and imbuement priorities. Use when the user asks to build/respec a character, plan a tree, pick gear attributes or imbuements, compare build strategies, or when they hit a level milestone and want to spend points. Also use when scraping new baiakidle.com wiki pages that affect build decisions.
---

# Baiak Idle build creation

The knowledge base is `docs/knowledge-base/`. Builds live in its `builds/`, generic game knowledge in
its `docs/knowledge-base/wiki/`, party-wide decisions in its `party.md`, and anything **measured** in a record such as
`docs/knowledge-base/stat-weights.md`, linked rather than restated.
Keep `docs/knowledge-base/wiki/` free of character names and party-specific verdicts — it is meant to serve any player. A build file is only as good as the mechanics it assumes — **most bad builds in this project came from unverified assumptions, not bad math.**

## Order of work

1. **Verify the mechanics that drive the build** (below). Do not skip this.
2. **Check the free levers first** — a respec costs `1,000 + 200 × points spent`. Rotation setup, ammo, imbuements and gear cost no points and may solve the problem outright.
3. **Allocate the tree**, then validate with the script — never by hand.
4. **Write the build file** from `reference/build-file-template.md`.
5. **State what you did not verify.** Every build file ends with open questions.

## Step 1 — Verify mechanics before rating anything

Four false assumptions produced a build that was simultaneously low-damage and fragile. Check these before writing a single number:

| Question | Where | Why it matters |
|---|---|---|
| Does the vocation have **attack spells**? | `docs/knowledge-base/wiki/07-magias.md` | Paladin has 4. An earlier build rated `Spell Damage` F-tier and zeroed the whole holy branch |
| What **skill do its spells scale on**? | `docs/knowledge-base/wiki/07-magias.md` | Paladin spells use *distance*, not Magic Level — so one stat feeds shots and spells, and a hybrid costs nothing |
| Does the **weapon have base atk**? | `docs/knowledge-base/wiki/08-equipamentos.md` | **bow/crossbow atk = 0** (damage is from ammo). `Weapon Attack` may multiply zero. Spear atk = 25 |
| Which **slots** can this vocation actually use? | `docs/knowledge-base/wiki/08-equipamentos.md`, `04-vocacoes.md` | Both pages wrongly claim shields are Knight-only |
| Does it get **role damage reduction** or **Magic Shield**? | `docs/knowledge-base/wiki/04-vocacoes.md`, `07-magias.md` | Druid gets both, Paladin neither. Explains survivability gaps that look like gearing problems |

**The wiki has confirmed factual errors.** When the user reports in-game testing, that wins — update the wiki file, keep the original wording quoted or struck through so they can report it upstream, and date the correction.

If a build decision depends on an unverified claim, say so and propose an in-game test rather than treating it as settled.

## Step 2 — Free levers before spending gold on a respec

Check and mention these every time:

- **Rotation slots (4).** No spell slotted = the character does not cast. Area spells need a `≥N` mob minimum or they burn mana on single targets. Healing spells need the HP trigger set (default 70%).
- **Ammo.** Bow damage *is* ammo damage. Upgrading arrows is the most direct Paladin damage lever and costs zero points. `diamond arrow` needs level 150.
- **Imbuements and gear attributes.** Defense bought through a shield + protection imbuements costs no talent points — which frees the entire tree budget for damage.

## Step 3 — Allocate and validate

### Cost model
- Budget = character level (1 point per level).
- **Small node:** rank `r` costs `r × cost`. Cumulative to rank `R` is `cost × R(R+1)/2`.
  Max (rank 10) = **55 pts** at cost 1, **110** at cost 2, **165** at cost 3.
- **Notable:** single rank, fixed 50–300.
- **Prereq: ANY-of.** A node unlocks with ≥1 rank in **at least one** of its `req` nodes — not all of them (verified against a live build via the API). Deep nodes are cheaper to reach than they look: always check whether a shorter branch already satisfies the requirement before paying for a second one.

### The two rules that decide most allocations

**Early ranks are cheap, late ranks are not.** Ranks 1–4 of a cost-1 node = 10 pts for 4 ranks; rank 10 alone = 10 pts for 1 rank. Spreading beats deepening until you have a reason.

**Compare stat-per-point at the margin, not node-vs-node.** The same stat appears at different costs on different tiers:

> `Blessed Ammunition` holy +1.0%/rank at **cost 1**
> `Sanctify` holy +1.2%/rank at **cost 2**
> `Crusader` holy +1.5%/rank at **cost 3**

> **🔴 CORRECTION (2026-07-25).** This section used to conclude *"8 ranks of Blessed Ammunition (36 pts for +8%) beats 4 ranks of Sanctify (20 pts for +4.8%) — the cheap node wins decisively."* **That comparison is invalid**, because it prices whole blocks instead of ranks. Rank cost scales with rank, so the correct unit is **stat per point at rank `r`**, which is `per_rank / (cost × r)`:
>
> | node | cost | r1 | r2 | r3 | r4 | r5 | r6 | r7 | r8 |
> |---|---|---|---|---|---|---|---|---|---|
> | Blessed Ammunition | 1 | 1.00 | 0.50 | 0.33 | 0.25 | 0.20 | 0.17 | 0.14 | 0.13 |
> | Sanctify | 2 | 0.60 | 0.30 | 0.20 | 0.15 | 0.12 | 0.10 | 0.09 | 0.08 |
> | Crusader | 3 | 0.50 | 0.25 | 0.17 | 0.13 | 0.10 | 0.08 | 0.07 | 0.06 |
>
> Blessed ranks 7–8 (15 pts, +2.0%) are **worse** than Sanctify ranks 1–3 (12 pts, +3.6%) and worse than Crusader ranks 1–2 (9 pts, +2.5%). The cheap node wins **early ranks**, not the whole budget. This error cost the `rp-183` draft ~4.7% holy damage before it was caught.

**Method:** build the full marginal ladder (`per_rank_value / (cost × r)`) across every candidate node, sort descending, and buy down the list until the budget runs out. The point where you stop is the same for every node — that cut line is what decides ranks, not any node-level verdict. `buildcode.py` has no allocator; write the ladder out in the build file so the cut line is auditable.

**Never dismiss a node by its category — only by its marginal rate.** The same draft dropped `Piercing Bolts` as "physical only" while physical was 34.5% of measured damage; its first three ranks (6 pts) outrank the 8th rank of anything holy. Likewise a cost-3 tier-8 node (`Crusader`) can beat a cost-2 tier-5 node (`Marksman`) outright. Combined with the ANY-of prereq rule, deep nodes are routinely 4 points of gateway away — check the reachability cost before assuming a tier is out of budget.

**Notables must beat the smalls they displace.** `Double Shot I` = 100 points for +6% second-shot chance; the same 100 points spread across cost-1 smalls buys far more. `Divine Caldera` at 50 wins because it opens a new damage *type* rather than scaling an existing one. Absorb notables are traps — `Aegis` maxed is 110 points for +1% absorb-all, worse than one shield.

### Validate with the script — always

Run everything **from the repo root** — every path below is root-relative, and so is
`scripts/extract_trees.py` further down. Do not `cd` into the skill.

```bash
B=.claude/skills/tibia-idle-build/scripts/buildcode.py
python3 $B selftest                      # confirm the encoder still matches a real code
python3 $B encode --voc P --level 171 --ranks '{"p_might":6,"p_caldera":1}'
python3 $B decode BT1-P171-0200081000...  # read an existing build back
```

`encode` checks max ranks, prereq chains and the point budget, sums every stat, and emits the import code. **Never hand-write a build code or a "Net:" line** — the script's totals are what go in the file.

`selftest` reproduces the real exported code in `docs/knowledge-base/builds/ed-163-damage-heal-duo.md`. If it ever fails, the node data is wrong and no generated code can be trusted.

Node data is `.claude/skills/tibia-idle-build/scripts/nodes.json`, covering **all five vocations** — Paladin + Druid documented in `docs/knowledge-base/wiki/05-arvore-de-talentos.md`, Knight/Sorcerer/Monk in `docs/knowledge-base/wiki/06-arvores-knight-sorcerer-monk.md`. It is **generated**, not hand-maintained: re-run `python3 scripts/extract_trees.py` from the repo root to refresh it from the client bundle after a deploy (`--check` diffs without writing). If a node looks wrong, re-extract before doubting the tree.

Tell the user to paste the code into the simulator and confirm the point total **before** paying for a respec. The format is reverse-engineered.

## Step 4 — Tier lists

Two tables per build file: rarity attributes and imbuements per slot.

**Rate by value per point at this character's actual stats, not by headline number.** The per-level values are in `docs/knowledge-base/wiki/01-tiers-raridade.md`. Convert to %DPS or effective-HP per level:

- `Crit Damage +1.5%/lvl` is worth `crit_chance × 1.5%`. At 12% crit that's +0.18%/lvl (C-tier); above ~30% crit it's top-tier. **Always state the crit chance the rating assumes.**
- `Crit Chance +0.35%/lvl` is worth `0.35% × crit_multiplier`. Powerful Strike (+40% crit dmg) nearly doubles it.
- `Onslaught +0.5%/lvl` → `0.5% × 60%` = +0.3%/lvl with **no setup** — often beats crit damage on a low-crit build.
- Elemental damage attributes only scale the elemental *slice*. Dead with no elemental imbuement; ~half value behind a Powerful (50%) conversion. **But if the vocation's spells are that element, it applies to 100% of that damage** — which is why `Holy Damage` is S-tier for a spell Paladin and F-tier for a pure shooter.

**Conditional ratings must carry their condition** ("S once the element is locked", "flips to A above ~30% crit"). A tier list without its assumptions is how the last one went wrong.

**Recurring conclusions:** `Defense`/`Armor` are physical-only and both characters kite → C. Elemental `Protect` beats them. `Protect All` is ~1/3 a targeted Protect. `Loot`/`Exp` have the biggest raw numbers and zero combat value — good on a piece that rolled nothing else.

**Forge discipline:** attribute gems are scarcer than items. Only level S/A attributes. Say so with a concrete example (a 2-attribute Rare with the right rolls beats a 3-attribute Epic with the wrong ones).

## Step 5 — Write the file

Use `reference/build-file-template.md`. Naming: `docs/knowledge-base/builds/<voc>-<level>-<concept>.md` (e.g. `rp-183-divine-hybrid-spear-shield.md`).

When a build supersedes an older one, add a banner at the top of the old file listing **which assumptions broke**, and link forward. Don't delete it — the reasoning trail is useful.

Cross-reference `docs/knowledge-base/wiki/` files with relative links so a claim can be traced to its source.

## Step 6 — Ripple the corrections

A build revision usually invalidates something already written. When a mechanic turns out to be wrong, grep for it and fix every file — `docs/knowledge-base/wiki/` notes sections, older build files, and any tier list that rated an attribute on the false premise. Leaving a stale S-tier rating in place is how the mistake gets repeated.
