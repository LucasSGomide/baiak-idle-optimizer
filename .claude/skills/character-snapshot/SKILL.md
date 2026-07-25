---
name: character-snapshot
description: Refresh character data in characters/ by calling the Baiak Idle tRPC API. Returns talent tree, equipment with tiers/attributes/imbuements, skills, Helper config and rotation. Use when the user asks to update character data, snapshot a character, check current gear or skills, says they leveled up, or when a build decision needs the character's real numbers.
---

# Character snapshot

`characters.list` returns **everything** the game knows about your characters. One API call replaces
all UI scraping.

```bash
export BAIAK_TOKEN='<paste token>'
python3 .claude/skills/character-snapshot/scripts/fetch_characters.py
```

Writes `characters/<name>-<vocation>.md` per character. **Those files are generated — never
hand-edit them, re-run the script.**

## The token

`localStorage['baiak-idle-token']` — DevTools → Application → Local Storage → `https://baiakidle.com`.

- The user sets `BAIAK_TOKEN` themselves. **Never read it from their browser, never print it, never
  write it to a file in the repo.**
- It expires. On `401 UNAUTHORIZED` the script says so — ask the user to re-copy it, don't retry.
- If `BAIAK_TOKEN` isn't set, ask the user to export it. Do not go hunting for it.

## Options

| Flag | Effect |
|---|---|
| *(none)* | fetch and write all characters |
| `--name Finório` | one character only |
| `--stdout` | print, write nothing |
| `--save-raw` | also dump the raw JSON next to the markdown |
| `--from-file r.json` | parse a saved response, no network — use when the user pastes a response |
| `--token ...` | overrides `$BAIAK_TOKEN` |

## What comes back

| Section | Contents | Why it matters |
|---|---|---|
| Core stats | level, XP, hpMax, mpMax, gold, stamina | Script cross-checks HP/mana against `100 + perLevel × level` and reports the difference as gear bonus |
| Skills | magic, distance, shielding, melee, fist | Exact, no scrolling a panel |
| **Talent tree** | `{node_id: rank}` | Script prices it via `nodes.json` and **flags unspent points** — the most common thing to miss after leveling |
| **Equipment** | per slot: item name, **rarity tier**, **rolled attribute ids + levels**, **imbuements with tier and remaining hunt-time**, upgrade level | The whole gear picture. Attribute ids are decoded via the table extracted from the client bundle |
| Rotation | 4 spell slots + `spellMinMobs` | What the character actually casts |
| **Helper config** | `healSpell`, `healBelow`, potions, `magicShieldEnabled`, target mode | Script warns when `healSpell` is empty — i.e. the character is potion-healing only |
| Prey / bestiary | active prey bonus, kill counts per monster | Farming context |

## After fetching — always do these

1. **Check for unspent talent points.** The script prints them in the tree section. Leveling grants
   points that sit unspent until allocated.
2. **Check imbuement time remaining.** It drains only during hunts. Expired slots are silently empty.
3. **Reconcile against the build file.** If the live tree differs from what `builds/` claims, the
   build file is aspirational, not applied — say so plainly rather than assuming it's live.
4. **Fix downstream files in the same session.** A snapshot that contradicts a `builds/` assumption
   means the build file is wrong; correct it now.

## Cross-checking gear against the in-game bonuses panel

The game's `SKILLS → BÔNUS (ITENS + BUILD + BOOSTS)` panel shows aggregate totals. Tree effects
(from `buildcode.py encode`) plus rolled attributes plus imbuements should reconcile to it exactly.
Verified on 2026-07-24:

> `Dano crítico +46%` = Power Shot 2% + Deadly Aim 2.5% + ring Crit Damage 1.5% + **Strike Powerful 40%** ✓
> `Life Leech +25.4%` = **Vampirism Powerful 25%** + helmet Life Leech 0.4% ✓
> `Ataque +31.5%` = Might 12% + Marksman 6% + Zealot 6% + Relentless 7.5% ✓

If a reconciliation doesn't close, something is unaccounted for — a boost, a prey bonus, or a wrong
assumption. Chase it; the model is exact when the inputs are right.

## Imbuement tiers

`tier` in the API is `1 = Basic · 2 = Intricate · 3 = Powerful`. `ms` is remaining **hunt time** in
milliseconds (pauses in town), which the script renders as hours.

## Fallback: reading the game UI

Only if the API is unavailable. Slower and lossier — it cannot show rarity tiers, rolled attribute
ids, or imbuement timers.

Open the game tab, expand `SKILLS`, click the character's name tab, scroll the panel body for
stats → skills → bonuses. **Screenshot + `zoom` rather than DOM queries** (panel labels live in
split/pseudo elements and text matching returns `null`). The window can resize between calls, so
re-screenshot immediately before each click. Restore any panel you toggled. Never touch equipment,
rotation, Helper settings, respec, Store or market.

## Related

- Damage share, crit rate and Onslaught proc rate are **not** in this data — they are measured off
  the game socket by [`tools/socket-capture/`](../../../tools/socket-capture/), and the resulting
  numbers live in [`measurements/`](../../../measurements/).
- Full API reference: [`wiki/09-api-trpc.md`](../../../wiki/09-api-trpc.md) · Postman collection:
  [`api/`](../../../api/).
