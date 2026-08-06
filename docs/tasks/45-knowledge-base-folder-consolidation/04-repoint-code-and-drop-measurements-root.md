# 04 — Repoint code citations and delete MEASUREMENTS_ROOT

**Roadmap:** [45](../../roadmap/45-knowledge-base-folder-consolidation.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The only live code tie to the moved folders is provenance: source comments naming the markdown
  that justifies a seeded number. Those numbers are in the database and the markdown is the only
  record of the method behind them, so a broken citation loses the method.
- `MEASUREMENTS_ROOT` is dead config pointing at a folder task 01 deletes. Leaving it would aim the
  config module at a path that no longer exists.
- Independent of tasks 02 and 03; any order.

## Technical details
- **Back-end** — `2026-08-01-ab-stat-weights.md` is cited as the source of truth by four live files:
  `stat-calibration.seeder.ts:18`, `stat-calibration.schema.ts:36`, `stat-calibration.vo.ts:45`,
  `calibration-observable.enum.ts:10`. Those numbers are seeded into the database and the markdown
  is the only record of the method behind them — every citation is repointed, none dropped.
- **Back-end** — `MEASUREMENTS_ROOT` (`environment.config.ts:62`) and its `.env.example` entry are
  **deleted**. Verified 2026-08-04: nothing reads the value, and `capture-report-markdown.util.ts`
  has no production caller — only its own test. Recording writes to `CAPTURE_STORAGE_ROOT`
  (`.captures/`) instead. `capture-report-markdown.util.ts` itself **stays**; deleting it belongs to
  exploration 06.
- **Back-end** — non-negotiable 4: environment variables are read only through the package's
  `config` module. Removing the key means removing it from the config schema, not just from
  `.env.example`.
- **Back-end** — `build-hunt-context.use-case.test.ts:192` cites `measurements/README.md` as ground
  truth; that README folds into `docs/knowledge-base/README.md` in task 01, and the overkill figure
  it quotes survives the fold. Repoint, do not delete the comment.
- **Back-end** — `capture-report-markdown.util.ts:8` and its test describe the markdown
  "`measurements/` holds". Reword to name the new home; the util's behaviour does not change.
- **Back-end** — fixture strings containing `measurements/...ndjson` (`capture.drizzle.dao.integration.mock.ts:91`,
  `spells.seeder.integration.test.ts:59`, `capture.schema.integration.test.ts:29,124`) are opaque
  file-path values, not references to the folder. Leave them alone or rename freely — they assert
  nothing about the repo layout.
- **Back-end / front-end** — wiki citations in source comments: `talent-node.vo.ts`,
  `talent-allocation.vo.ts`, `special-unrated-reason.enum.ts`, `objective-weighting.vo.ts`,
  `build-code.vo.test.ts`, `spell.mapper.ts`, `imbuement.mapper.ts` (+ test), `server-config.seeder.ts`,
  `reference-source.type.ts`, `filter-preset.seeder.ts`, `vocation.schema.ts`, `imbuement.schema.ts`,
  `enums.schema.ts`, `talent.controller.integration.test.ts`, `baiak-game.http.adapter.mock.ts`,
  `tree-score-sanity.integration.test.ts`, `stat-calibration-sanity.integration.test.ts`,
  `packages/web/src/features/planner/utils/stat-label.util.ts` (+ test),
  `packages/web/src/features/boss/utils/boss-format.util.ts`.
- **Scripts / tools** — `scripts/rank_hunts.py:30` cites `measurements/2026-07-25-glooth-baseline.md`,
  a file that no longer exists; fix or drop the reference. `scripts/extract_catalog.py`,
  `extract_trees.py`, `fetch_server_config.py`, `tools/socket-capture/internals.md:195` and
  `api/baiak-idle.postman_collection.json` also cite moved paths.
- **Dependencies** — `tools/socket-capture/` is deliberately out of scope as a *location*; only its
  citations are repointed. Exploration 06 routes the folder itself to `scripts/socket-capture/`.

## Acceptance criteria
- [x] `(unit)` the config module's environment schema has no `MEASUREMENTS_ROOT` key, and parsing a
      valid environment without it succeeds
- [x] `(manual)` `git grep -n 'MEASUREMENTS_ROOT'` returns nothing, including `.env.example`
- [x] `(manual)` all four stat-calibration provenance comments
      (`stat-calibration.seeder.ts`, `stat-calibration.schema.ts`, `stat-calibration.vo.ts`,
      `calibration-observable.enum.ts`) name `docs/knowledge-base/stat-weights.md`, and that file
      exists
- [x] `(manual)` `git grep -nE '(^|[^./])(wiki|builds|measurements)/' -- packages scripts tools api`
      returns only opaque fixture path strings, no repo-layout reference
- [x] `(manual)` no surviving citation names `2026-07-25-glooth-baseline.md`
- [x] `(manual)` `packages/api/src/entry-point/cli/capture-report-markdown.util.ts` still exists
- [x] `(manual)` `make check` passes, including `test-integration` and both builds

## References
- `packages/api/src/config/environment.config.ts:62` — `MEASUREMENTS_ROOT`, being deleted.
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — the seeder whose
  provenance comment must survive the move.
- `scripts/rank_hunts.py:30` — cites a `measurements/` file that no longer exists.
- `packages/api/src/application/read/build-hunt-context.use-case.test.ts:192` — cites
  `measurements/README.md` as ground truth.
- `docs/explorations/06-retire-the-markdown-folders.md` — `measurements/` has exactly two code ties,
  `MEASUREMENTS_ROOT` and the markdown util; only the first goes here.
- `CLAUDE.md` non-negotiable 4 — env vars are read only through the `config` module.

## Implement with
`/api-feature`
