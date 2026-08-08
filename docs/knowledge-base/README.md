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
| `boss-runs/` | One record per standalone boss run — the four fought on 2026-08-02 | Specific |
| `stat-weights.md` | The measured A/B stat weights. **The source of truth for any measured number** | Specific |
| `known-limitations.md` | **Read before trusting a number.** Properties of the data and tooling that quietly mislead an analysis, each naming who owns the fix | Specific |
| `.claude/skills/` | Skills: build creation, wiki scraping, character snapshots | — |

`data/`, `api/`, `scripts/`, `tools/` and `.claude/skills/` are at the repo root; everything else in
the table is in this folder.

**Where things belong.** A fact about the game goes in [`wiki/`](wiki/). A decision about these two
characters goes in [`party.md`](party.md) or [`builds/`](builds/). A number that was observed rather
than derived goes in a measurement record such as [`stat-weights.md`](stat-weights.md) and is
*linked* from everywhere else, never restated.

### Reading a measurement record

A capture report is rendered from a capture the loader already ingested, one markdown file per
report, named `{date}-{hunt}[-{label}].md` from the capture itself rather than from the day it was
rendered. **Those files are appended to, never rewritten:** a name collision (same hunt, same day) is
an error, and the fix is a label saying what was different about the run — not an overwrite. A record
you can silently replace is not a record.

The same numbers are on screen at `/captures/:id` in the app, and two captures can be compared at
`/captures/compare`. What lands here are the ones worth keeping in git next to the build docs that
cite them.

- **Damage is damage inflicted, not damage-to-kill.** The measured baseline overkills by ~13%
  (Glooth Brigand takes ~5,450 against an effective 4,800), so a damage total overstates lethality.
- **Boss and trash are reported separately.** Boss waves are 15.7% of all combat events; the `all`
  segment exists, but comparing two runs on it hides a different boss/trash mix.
- **Crit rate is disputed.** The game's bonuses panel disagrees with the measured rate. Every crit
  figure is what was measured, unadjusted, and carries the caveat.
- **Per-hour rates use time spent in waves**, not wall clock, so idle time between waves does not
  deflate them.
- A capture flagged heterogeneous spans a build change. Its numbers are not one configuration.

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
make character-snapshot                   # -> an immutable snapshot per character, in Postgres

# validate a talent allocation and generate its import code
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py encode --voc P --level 173 --ranks '{...}'
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py decode BT1-P173-...
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py selftest

# capture combat off the game socket: `make dev`, then press Record on the game page
# (install the userscript first — see tools/socket-capture/README.md)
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

See [`party.md`](party.md) — roster, measured damage split, the hunt decision, and the open
questions blocking the next move.
