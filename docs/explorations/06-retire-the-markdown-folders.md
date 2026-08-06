# 06 — Retire the markdown knowledge-base folders into the app

**Depends on:** R08, R10, R20 · **Estimate:** 8 · **Verdict:** viable, not yet spiked

## Context
- The repo still carries the knowledge base it had before the app existed. `data/` is generated,
  `docs/knowledge-base/builds/` and its measurement records are hand-kept records the app is meant to
  replace, and `tools/` is a top-level folder holding one script.
- **Repointed 2026-08-05 by roadmap 45.** `wiki/`, `builds/`, `party.md` and the A/B stat weights now
  live under `docs/knowledge-base/`; the `measurements/` folder is gone, its README folded into
  `docs/knowledge-base/README.md` and its one file into `docs/knowledge-base/stat-weights.md`. Only
  the paths changed — every blocker below still holds.
- Roadmap 19 proved the shape: the API took over recording and Python left with it. The same
  argument applies to what is left.

## Technical Details:
- **Back-end** — a `reference:scrape` CLI replaces the three Python extractors: fetch the live
  bundle, locate tables by code shape, write `data/*.json`. TypeScript, under `entry-point/cli/`.
- **Back-end** — `db-seed-reference` gains the scrape as a prerequisite, so a fresh clone seeds with
  no committed JSON. CI runs it too, and `data/` becomes gitignored.
- **Scripts** — `tools/socket-capture/` moves to `scripts/socket-capture/`. `scripts/` becomes the
  one place a runnable lives, and `tools/` disappears.
- **Scripts** — `rank_hunts.py` is the last Python holdout and stays until roadmap 11 ports it.
- **Docs** — `docs/knowledge-base/builds/` goes once roadmap 08 and 10 render allocation and gear on screen. The
  `tibia-idle-build` skill writes there and must be repointed in the same change.
- **Docs** — `docs/knowledge-base/stat-weights.md` and any later measurement record go once roadmap
  20 puts the report behind a screen. `capture-report-markdown.util.ts` goes with them.
- **Database** — none. Reference rows already upsert on their natural game key.
- **Seeders** — the reference seeder's input path is unchanged; only what writes it changes.
- **Dependencies** — none. The extractors use only HTTP and regex today.
- **Front-end** — none.

### Technical References:
- `packages/api/src/config/database/seeders/reference/hunt.mapper.ts`, `item.mapper.ts` — read
  `data/*.json`; the reason gitignoring it is not a docs change.
- `packages/api/src/config/database/seeders/reference-source.util.ts` — `loadReferenceSources`.
- `packages/api/src/domain/value-object/monster-profile.vo.ts` — also reads `data/`.
- `packages/api/src/config/database/seeders/game-snapshot.seeder.integration.test.ts` — a test that
  needs the JSON present.
- `scripts/extract_catalog.py` — locates tables by code shape, never by name or offset. The
  behaviour the CLI has to keep.
- `scripts/extract_trees.py` — writes `nodes.json`, and its `--check` mode diffs without writing.
- `scripts/fetch_server_config.py` — `adminConfig.monsterMult`; without it every HP figure is 2× off.
- `scripts/rank_hunts.py` — roadmap 11's parity baseline.
- `packages/api/src/application/read/report-parity.test.ts:5,39-40` — pins the
  `tools/socket-capture` path.
- `packages/api/src/application/write/capture-frame.type.ts:2` — documents the same path.
- `.claude/skills/tibia-idle-build/SKILL.md:8,115` — `docs/knowledge-base/builds/<voc>-<level>-<concept>.md`.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — generated into a skill, not into `data/`.
- `packages/api/src/entry-point/cli/capture-report-markdown.util.ts` — the only renderer of a
  measurement record.
- `.prettierignore:25` — `nodes.json` is excluded because a script generates it.

## Blockers:
- **Gitignoring `data/` makes seeding depend on the network.** `reference/hunt.mapper.ts` and
  `game-snapshot.seeder.integration.test.ts` read the JSON today, so a fresh clone and CI both need
  the scrape to succeed first. A bundle shape change then breaks seeding, not just one script.
- **`extract_trees.py` writes into a skill.** Its output is
  `.claude/skills/tibia-idle-build/scripts/nodes.json`. Skills are explicitly out of scope, so the
  replacement CLI still has to write there.
- **`docs/knowledge-base/builds/` cannot go before roadmap 08 and 10**, both `not-started`. It is the only record of
  what is applied in-game, and `tibia-idle-build/SKILL.md:115` would be writing into a deleted
  folder — the same break `characters/` caused in the `character-snapshot` skill, which was deleted
  rather than repointed.
- **The measurement records cannot go before roadmap 20**, `not-started`.
  `docs/knowledge-base/README.md` calls them "the source of truth for any measured number", and `docs/roadmap/20-capture-refresh-button.md` already needs
  re-planning after 19.
- **Moving `tools/` is a spec change.** `report-parity.test.ts:39-40` asserts the userscript and
  self-test exist under `tools/socket-capture`, so a bare `git mv` fails the gate.
- **Deleting `rank_hunts.py` would repeat a mistake 19 avoided.**
  `docs/roadmap/11-hunt-selector.md:12` says "port `rank_hunts.py` onto the database with a parity
  test against its current output". `report.py` was kept until its fixture was frozen; this needs
  the same treatment.

## Findings
- `data/` is a build input, not documentation: five files under `packages/api/src` read it.
- The measurement records had exactly two code ties — `MEASUREMENTS_ROOT`, deleted by roadmap 45,
  and the markdown util, which is all that is left.
- Python inventory is five files: four in `scripts/`, one inside a skill
  (`tibia-idle-build/scripts/buildcode.py`). Only the four in `scripts/` are in scope — the
  `character-snapshot` skill was deleted once the API took over snapshotting.
- `tools/socket-capture/` holds three things, and only one is a script: an installed userscript, a
  Node self-test, and `internals.md`, which is cited from the wiki and the postman collection.
- The four `data/*.json` files each carry `_note: extracted by scripts/extract_catalog.py`, so the
  provenance line has to move to the new CLI too.
