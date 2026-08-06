# 45 — Consolidate the knowledge base under docs/

**Depends on:** — · **Status:** done · **Estimate:** 3

## Context
- The repo root still carries the pre-application layout: `wiki/`, `builds/`, `measurements/` and
  `party.md` sit beside `packages/`, `docs/`, `scripts/` and `tools/`. Nine top-level entries for
  two things, which is the clutter [30](30-docs-and-ci-revamp.md) documented but did not move.
- `docs/knowledge-base.md` already describes all four as one thing. This puts the files where the
  doc says they are, and that file becomes `docs/knowledge-base/README.md`.
- **Not a delete.** The knowledge base is the only record of decisions the app cannot yet render.
  `docs/explorations/06-retire-the-markdown-folders.md` is where deletion lives, and its blockers
  still hold: `builds/` waits on roadmap [08](08-gear-planner.md) (`not-started` — [10](10-talent-planner.md)
  has since shipped), `measurements/` on [20](20-capture-refresh-button.md) (`not-started`).
- **`tools/socket-capture/` is deliberately out of scope.** Exploration 06 already routes it to
  `scripts/socket-capture/`; doing it here would pre-empt that item. `tools/` survives this change.
- Housekeeping. Ships no feature; it moves files and repoints references.

## Technical Details:
- **Docs** — `wiki/` → `docs/knowledge-base/wiki/`, `builds/` → `docs/knowledge-base/builds/`,
  `party.md` → `docs/knowledge-base/party.md`. Use `git mv` so history follows.
- **Docs** — `docs/knowledge-base.md` becomes `docs/knowledge-base/README.md`. Its relative links
  move a level again: `../party.md` becomes `party.md`, `../measurements/` resolves inside the
  folder. Every link in it must be re-resolved, not adjusted by eye.
- **Docs** — `measurements/` is **not** moved wholesale. Only `2026-08-01-ab-stat-weights.md` moves,
  to `docs/knowledge-base/stat-weights.md`; `measurements/README.md` folds into the knowledge-base
  README, and the folder goes. It has no other contents.
- **Back-end** — `2026-08-01-ab-stat-weights.md` is cited as the source of truth by four live files:
  `stat-calibration.seeder.ts:18`, `stat-calibration.schema.ts:36`, `stat-calibration.vo.ts:45`,
  `calibration-observable.enum.ts:10`. Those numbers are seeded into the database and the markdown
  is the only record of the method behind them — every citation is repointed, none dropped.
- **Back-end** — `MEASUREMENTS_ROOT` (`environment.config.ts:62`) and its `.env.example` entry are
  **deleted**. Verified 2026-08-04: nothing reads the value, and `capture-report-markdown.util.ts`
  has no production caller — only its own test. Recording writes to `CAPTURE_STORAGE_ROOT`
  (`.captures/`) instead. Leaving it would point config at a folder this item removes.
  `capture-report-markdown.util.ts` itself stays; deleting it belongs to exploration 06.
- **Skills** — `.claude/skills/tibia-idle-build/SKILL.md:8,90,115` writes
  `builds/<voc>-<level>-<concept>.md` and must be repointed, or it writes into a deleted folder —
  the break `characters/` caused in the `character-snapshot` skill. `baiak-wiki-scrape` writes into
  `wiki/` and needs the same treatment.
- **Docs** — 164 `wiki/` references across 68 files and 31 `builds/` references across 20. Many are
  bare citations (`wiki/04`, `wiki/08`) rather than markdown links, so a blind find-and-replace on
  `wiki/` will corrupt prose. Rewrite by resolving each, not by regex.
- **Docs** — `CLAUDE.md`'s "Two things live in this repo" list and `README.md`'s knowledge-base link
  both name the old paths.

### Technical References:
- `docs/knowledge-base.md` — created by roadmap 30; becomes the moved folder's README.
- `docs/explorations/06-retire-the-markdown-folders.md` — the deletion item this one must not
  pre-empt. Its Technical References list every code tie to `builds/` and `measurements/`.
- `.claude/skills/tibia-idle-build/SKILL.md`, `.claude/skills/baiak-wiki-scrape/SKILL.md` — the two
  skills that *write* into the moved folders.
- `packages/api/src/config/environment.config.ts:62` — `MEASUREMENTS_ROOT`, being deleted.
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — the seeder whose
  provenance comment must survive the move.
- `scripts/rank_hunts.py:30` — cites a `measurements/` file that no longer exists; fix or drop the
  reference while nearby.
- `packages/api/src/application/read/build-hunt-context.use-case.test.ts:192` — cites
  `measurements/README.md` as ground truth.

## Open questions:
- **Does `party.md` move or stay at root?** Read as "move with the rest" from the grilling on
  2026-08-04 — the answer given was "keep it for now", which ruled out deleting it, not moving it.
  Worth one line of confirmation before the breakdown.

## As built
- **The 164 `wiki/` references were mostly inside the moved folders.** Every `../wiki/`, `../builds/`
  and `../party.md` link between the four survived the move untouched, because they moved together.
  What actually had to be rewritten outside them was ~100 bare backtick citations, and those were a
  mechanical prefix, not a re-resolution.
- **The move exposed dangling links the old layout hid.** `builds/ed-147-damage-heal-duo.md` (the
  file is `ed-163`) and a root `roadmap.md` deleted by item 30 had been broken for weeks; nothing
  checks markdown links, so only re-resolving every one of them found it. A link check would have
  caught both — worth its own item.
- **`measurements/README.md` was the only record of how a report is read.** Folding it into
  `docs/knowledge-base/README.md` as "Reading a measurement record" kept the five bullets and the
  append-never-rewrite rule; deleting the folder without the fold would have lost them.
- **Exploration 06 needed a dated note, not just new paths.** Its blockers all still hold, but the
  folder it argues about no longer exists under that name, so the record says what moved and when.

## Blockers:
- None. No schema, no dependency on an unfinished item. The one live code tie
  (`MEASUREMENTS_ROOT`) is dead config, verified.
