# Baiak Idle — knowledge base & tooling

A game-mechanics knowledge base for [Baiak Idle](https://baiakidle.com), plus the tooling that
produced it: bundle extraction, API access, and read-only combat capture.

It doubles as the working notes for one **Elder Druid + Royal Paladin** duo — but the two are kept
apart on purpose, because the knowledge base is meant to serve any player.

## Layout

| Path | What's in it | Scope |
|---|---|---|
| `wiki/` | **The knowledge base.** Game mechanics, numbered and source-linked | **Generic** — no character names, no party-specific verdicts |
| `data/` | **Generated.** 60 hunts, 276 monsters, 96 bosses, 9760 items, live server config | Generic |
| `api/` | Postman collection for the tRPC API | Generic |
| `scripts/` | Extract and refresh generated data (`data/`, the talent trees) from the client bundle and public endpoints | Generic |
| `tools/socket-capture/` | Read-only capture of the game's Colyseus socket → measured combat numbers | Generic |
| `party.md` | **This party**: roster, measured damage profile, hunt choice, open decisions | Specific |
| `builds/` | Per-character builds — allocation, import code, attribute tier list, imbuement priorities | Specific |
| `characters/` | **Generated** live character state. Do not hand-edit | Specific |
| `measurements/` | Capture reports. **The source of truth for any measured number** | Specific |
| `roadmap.md` | Planned tooling, ordered by value-per-effort | — |
| `.claude/skills/` | Skills: build creation, wiki scraping, character snapshots | — |

**Where things belong.** A fact about the game goes in `wiki/`. A decision about these two characters
goes in `party.md` or `builds/`. A number that was observed rather than derived goes in
`measurements/` and is *linked* from everywhere else, never restated.

### Three script locations, three different jobs

- **`scripts/`** — refresh **data**. Run occasionally; output lands in `data/`.
- **`tools/`** — **instruments** with their own setup, lifecycle and docs (currently the socket capture).
- **`.claude/skills/*/scripts/`** — invoked **by a skill**, not by hand.

## Common tasks

```bash
# refresh the extracted catalog and live server multipliers
python3 scripts/extract_catalog.py        # -> data/{monsters,hunts,items,bosses}.json
python3 scripts/fetch_server_config.py    # -> data/server-config.json  (needed: monsters run at 2x HP)

# refresh all five talent trees from the bundle (--check diffs without writing)
python3 scripts/extract_trees.py          # -> .claude/skills/tibia-idle-build/scripts/nodes.json

# rank hunts for the party's measured damage mix
python3 scripts/rank_hunts.py --level 154
python3 scripts/rank_hunts.py --level 154 --compare    # ice vs earth side by side

# refresh character data from the API (token from DevTools > Local Storage > baiak-idle-token)
export BAIAK_TOKEN='...'
python3 .claude/skills/character-snapshot/scripts/fetch_characters.py

# validate a talent allocation and generate its import code
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py encode --voc P --level 173 --ranks '{...}'
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py decode BT1-P173-...
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py selftest

# capture combat off the game socket (install the userscript first — see tools/socket-capture/README.md)
make socket-capture duration=30m                     # window -> tools/socket-capture/captures/*.ndjson
make capture-load file=tools/socket-capture/captures/<file>.ndjson
make capture-report id=<captureId> label=post-respec  # -> measurements/<date>-<hunt>-<label>.md
```

`BAIAK_TOKEN` is a session credential — keep it in the environment, never in a file here.

## Ground rules learned the hard way

1. **The official wiki has confirmed errors.** In-game testing and API data override it. When
   correcting, keep the original wording quoted or struck through and date the correction — see
   `wiki/04`, `wiki/08`.
2. **Verify mechanics before rating anything.** Every bad build here came from an unverified
   assumption, not bad math — "the Paladin has no spells" (false), "Weapon Attack is S-tier" (bows
   have atk 0), "prereqs are all-of" (they're any-of).
3. **Measure before you conclude, and measure long enough.** A 5½-minute capture reported a 5.6% crit
   rate; the finished 42-minute capture of the same session said 2.48%. The short number had already
   propagated into four documents before it was caught.
4. **Tier ratings must carry their conditions.** "S-tier" is meaningless without the crit chance,
   element, or loadout it assumes.
5. **Never hand-write an import code or a stat total.** `buildcode.py` does both and self-tests
   against a real exported code.
6. **Read-only against the game.** No mutations via the API, no changing settings while inspecting,
   never touch the auth token, never inject a socket frame.

## Current state

See [`party.md`](./party.md) — roster, measured damage split, the hunt decision, and the open
questions blocking the next move.
