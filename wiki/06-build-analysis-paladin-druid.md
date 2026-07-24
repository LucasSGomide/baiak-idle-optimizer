# Initial Build Analysis — Level 200 Royal Paladin + Elder Druid (duo)

> Companion to `05-build-simulator-paladin-druid.md` (full node data, cost model, build-code format).
> Date: 2026-07-24 · Goal set by player: **balanced duo synergy, hunting together as a party**. Paladin = DPS partner; Druid = **support/healer + AoE farmer blend** (Druid currently does strong damage, so keep some of that).
> Status: **analysis only** — no committed build yet. This ranks nodes by value-per-point so you can allocate yourself.

---

## 1. The 200-point reality

At level 200 you have **200 points** per character. A full tree is ~4,500. So you fund roughly **1–2 key notables + a spread of cheap early small ranks**, or one deep notable and little else.

**Efficiency law (from the cost model):** a small node's rank *r* costs `r × baseCost`. **Rank 1 is always the best value; rank 10 is the worst.** Spreading rank 1–4 across several cost-1 smalls buys far more stat per point than maxing one node. Save high ranks (7–10) for only your single best node.

### Which notables are actually reachable at 200 pts
Cost = cheapest path to unlock (rank-1 on the prereq chain + the notable's fixed cost). Prereqs are **OR** (need only one listed parent), verified in-app.

**Paladin**
| Notable | Effect | Min unlock cost | In 200-pt budget? |
|---|---|---|---|
| Positional Tactics | atk spd +6%, crit chance +3% | 54 | ✅ easily |
| Divine Caldera | spell dmg +6%, holy dmg +4% | 54 | ✅ **HIGH value — see correction below** |
| **Sharpshooter** | **crit dmg +15%, crit chance +3%** | 108 | ✅ **best DPS lump** |
| Double Shot I | +6% chance of a full 2nd shot | 154 | ✅ but eats most of budget |
| Ballistic Mastery | ignore 20% enemy elem resist | 162 | ✅ but eats most of budget |
| Culling Shot | +35% dmg vs <25% HP | 215 | ❌ (needs ~lvl 215) |
| Divine Grenade | holy +8%, spell +6% | 216 | ❌ |
| Double Shot II / III, Avatar of Light | — | 304 / 319+ | ❌ far out |

**Druid**
| Notable | Effect | Min unlock cost | In 200-pt budget? |
|---|---|---|---|
| Blessing of the Grove | HP +6%, spell heal +6% | 54 | ✅ easily (cheap sustain) |
| **Hail Storm** | ice +8%, spell dmg +4% | 107 | ✅ (AoE-ish damage) |
| **Healing Link** | **spell heal +10%, mana +4%** | 107 | ✅ **best support lump** |
| Wild Chain I | rod auto jumps to +1 monster (60%) | 155 | ✅ but eats most of budget |
| Wrath of Nature | earth +8%, spell dmg +5% | 161 | ✅ but eats most of budget |
| Twin Bursts | ice +6%, earth +6% | 214 | ❌ (needs ~lvl 214) |
| Gift of Life | survive lethal hit, heal 40% (60s CD) | 217 | ❌ just out of reach |
| Wild Chain II, Avatar of Nature | — | 305 / 320 | ❌ far out |

> ⚠️ Note: two notables can share a prerequisite chain, so buying a second one costs *less* than its standalone unlock number. But you still can't fit two 150+ notables in 200 points.

---

## 2. Royal Paladin — value-per-point ranking (DPS partner)

The Paladin is the burst carry and, importantly, **takes full damage (no role reduction)** — so a chunk of points must buy survival, and the Druid's heals cover the rest.

**Damage multipliers that stack cleanly with your bow/crit gear (spend here first):**
1. **Sharpshooter** (notable, ~108 to unlock) — +15% crit dmg **and** +3% crit chance in one node. Highest damage-per-point lump in budget. Its path (Might → Marksman) is also pure atk%. **Top pick.**
2. **Keen Aim** (crit chance, cost 1) → **Precision** (crit chance, cost 1) → **Power Shot** (crit dmg, cost 1) — cheap crit core; grab rank 1–5 each. Best raw value-per-point in the tree.
3. **Might → Marksman → Relentless/Zealot** (atk%, cost 1→2) — flat attack scaling; rank up the cost-1 Might first.
4. **Rapid Fire** (attack speed, cost 1) + **Positional Tactics** (notable, 54) — more shots = more DPS and more crit/leech procs.
5. **Deadly Aim / Lightbringer / Power Shot** (crit dmg) and **Hawkeye** (crit chance) — deeper, cost 2–3; only after the cheap crit core is filled.

**Identity notables — choose at most ONE (both are ~150+):**
- **Double Shot I** (154) — signature "second full shot" 6%. Strong but consumes 3/4 of the budget, leaving only ~46 pts for smalls. At lvl 200, likely **lower total DPS** than Sharpshooter + a wide crit/atk spread. Becomes worth it later when you can also afford Double Shot II/III.
- **Ballistic Mastery** (162) — 20% elemental-resist pierce; great specifically for hunts where mobs resist your element. Situational.

**Survival (don't skip — Paladin has no role damage reduction):**
- **Vitality** (HP, cost 1), **Holy Ward / Aegis / Bastion** (absorb), **Lifesteal Shot** (life leech, cost 1). A few rank-1s here keep you alive between Druid heals. Lifesteal also scales with your high crit.

> **🔴 CORRECTION (2026-07-24) — the line below is WRONG and produced a bad build.**
> The Royal Paladin **has four spells** (`exori con` Ethereal Spear, `exori gran con`, `exevo mas san` Divine Caldera, `exori dir san` Divine Barrage) and they are **already in the live rotation**. `spellDmgPct` and holy damage are both live. See [07-magias.md](./07-magias.md) and [09-api-e-combat-log.md](./09-api-e-combat-log.md).
> Paladin spells scale on **distance skill**, so a holy/spell hybrid costs nothing in shot damage. Only `san` spells are holy — Ethereal Spear is physical.

~~**Skip for Paladin:** Divine Caldera, Divine Grenade, spell-damage nodes — bow shots are basic attacks, not spells; `spellDmgPct` does nothing for them.~~ *(struck: false)*

**Recommended Paladin direction at 200 pts:** Sharpshooter + Positional Tactics as your two notables (~108 + a bit more shared path), then dump the rest into the cost-1 crit core (Keen Aim/Precision/Power Shot) and Might, with ~30–40 pts into Vitality + Lifesteal for survival. Hold Double Shot for a higher level.

---

## 3. Elder Druid — value-per-point ranking (support/healer + AoE blend)

The Druid already has the **10% support role damage reduction** and heals — it's the party's survival engine. It also naturally does good spell damage (Ice/Earth). Blend both.

**Support core (this is the Druid's job for the duo — spend here first):**
1. **Healing Link** (notable, ~107) — +10% spell heal, +4% mana. Biggest single upgrade to your party-sustain throughput. **Top support pick.**
2. **Blessing of the Grove** (notable, 54) — +6% HP, +6% spell heal, very cheap. Grab early.
3. **Mending → Lifebloom → Lifekeeper** (spell heal, cost 1→2→3) and **Spring / Nature's Bond** (mana). Rank 1–5 of the cost-1 heal/mana smalls are excellent value.

**Damage you keep (Ice/Earth caster — cheap and high value):**
4. **Nature's Wrath** (spell dmg, cost 1, root) → **Winter Heart / Elder Wisdom / Evergreen** (spell dmg) — spell damage scales ALL your offensive spells; the cost-1 root is the single best damage-per-point node.
5. **Frost Attunement / Terra Attunement** (ice/earth dmg, cost 1) — pick the element your rotation leans on; rank the cheap ones.
6. **Hail Storm** (notable, 107) — ice +8%, spell +4%, a traveling AoE-ish damage aura; good if you want to keep the damage identity.

**AoE farm identity — the expensive option:**
- **Wild Chain I** (155) — makes the rod **auto-attack cleave to +1 nearby monster**. This is the true "AoE farmer" pick, but at 155 it leaves only ~45 pts, forcing you to drop most healing investment. **Tension:** you can't fund Wild Chain I *and* Healing Link at 200 (262 combined). For a party where the Paladin already provides kill power, **prioritize Healing Link (support) over Wild Chain I at 200**, and revisit Wild Chain once you out-level into ~300 points.

**Survival extras:** **Barkskin / Grove Guardian** (HP), **Ice Ward / Stone Skin / Deep Roots** (absorb), **Sap Life** (life leech). A few rank-1s round out durability.

**Recommended Druid direction at 200 pts (support + kept damage):** Blessing of the Grove (54) + Healing Link (~107, shares part of the path) as the support spine, then fill the cost-1 spell-damage + heal smalls (Nature's Wrath, Mending, Frost/Terra Attunement, Lifebloom). This keeps meaningful damage while making you the party's healer. Defer Wild Chain I and Gift of Life (both need more points than 200 allows for a balanced sheet).

---

## 4. Duo synergy notes (party hunting together)

- **Division of labor:** Paladin = single-target burst / boss killer; Druid = party heals + kept AoE-ish spell damage + the 10% role reduction. No wasted overlap — Druid doesn't chase crit/attack-speed, Paladin doesn't chase spell/heal.
- **The critical synergy:** Paladin takes **full damage** and is your most fragile member in practice. **Druid's Healing Link + Blessing of the Grove directly keep the Paladin alive**, letting the Paladin spend more of its own points on damage instead of survival. This is the core reason to prioritize Druid support at 200.
- **Elemental pairing:** if you push the Druid toward Ice or Earth, match the Paladin's one damage imbuement (and any Ballistic Mastery resist-pierce) to hunts where that element is strong — so both characters exploit the same monster weaknesses on a given hunt.
- **Execute/boss phase:** Culling Shot (Paladin) and Gift of Life (Druid) are both just out of budget at 200 — they become the natural next targets as you level past ~215, turning the duo into a boss-farming pair (Paladin executes low-HP bosses, Druid survives lethal hits).

---

## 5. What to hand me when you want committed builds

Because I've decoded the import/export format (see file 05), once you confirm a direction I can emit ready-to-paste `BT1-P200-...` / `BT1-D200-...` codes. To finalize I'd want:
- Whether the Paladin takes **Double Shot I now** or defers it (biggest branch point).
- Whether the Druid keeps **Wild Chain I (AoE)** or goes **full support** at 200.
- Your current/target **hunt element** (Ice vs Earth for Druid; which element imbuement for Paladin) so elemental nodes are picked to match.
