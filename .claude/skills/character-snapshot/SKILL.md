---
name: character-snapshot
description: Refresh character data in characters/ by calling the Baiak Idle tRPC API. Returns talent tree, equipment with tiers/attributes/imbuements, skills, Helper config and rotation. Use when the user asks to update character data, snapshot a character, check current gear or skills, or says they leveled up.
---

# Character snapshot

Writes a point-in-time snapshot of each character to `characters/<name>-<vocation>.md`. One API call,
one file per character, always overwritten. **Nothing else** — no diffing against the previous
snapshot, no touching `builds/`, no follow-up analysis unless the user asks for it.

```bash
export BAIAK_TOKEN='<paste token>'
python3 .claude/skills/character-snapshot/scripts/fetch_characters.py
```

The generated files are outputs — never hand-edit them, re-run the script.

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

## If the API is down

Report the error and stop. There is no fallback path — the game UI cannot show rarity tiers, rolled
attribute ids or imbuement timers, so a UI-scraped snapshot would be wrong in the ways that matter.

## What lands in the file

Core stats (level, XP, hpMax/mpMax vs. the per-level formula, gold, stamina) · skills · talent tree
priced via `nodes.json` with unspent points flagged · equipment per slot with rarity tier, rolled
attribute ids + levels, imbuements and upgrade level · rotation and `spellMinMobs` · Helper config ·
prey and top bestiary kills.

Two things the rendering leaves to the reader: imbuement `ms` is remaining **hunt** time (it doesn't
drain in town), and an empty `healSpell` is the UI's *automatic* mode, not a missing heal.

Anything the snapshot flags — unspent points, expired imbuements, a tree that disagrees with a build
file — is worth mentioning in one line. Acting on it is a separate job for `tibia-idle-build`.
