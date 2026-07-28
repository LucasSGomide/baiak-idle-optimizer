# 01 — Feature folders by type

**Roadmap:** [16](../../roadmap/16-front-end-foundation.md) · **Scope:** front-end · **Depends on:** —

## Context
- `features/capture/` holds 14 non-test files against a documented limit of 8. Prefixed filenames
  (`capture-report-*`, `capture-diff-*`) are grouping being faked.
- Paths have to settle before four screens are rebuilt on them, or every rebuild moves twice.

## Technical details
- **Front-end** — every feature folder gets subfolders by type: `pages/`, `components/`, `utils/`,
  `types/`, `mocks/`, `hooks/`. **A folder is only created when it has at least one file** — `home/`
  does not get five empty directories.
- **Front-end** — `mocks/` holds `*.mock.ts`, `*.msw.mock.ts` and `*.harness.tsx`. Tests stay
  colocated with their subject inside whichever subfolder it lives in.
- **Front-end** — applies to `capture/`, `character/` and `home/`, not just the oversized one.
- **Front-end** — `capture-imports.architecture.test.ts` asserts on the current flat paths and will
  fail on the first move; it is rewritten as part of this task, walking the tree recursively rather
  than `readdirSync` on one directory.
- **Front-end** — `.oxlintrc.json` encodes cross-feature bans by path. The `**/features/*/*` group
  now matches a feature's *own* `@/features/capture/pages/x`, and the `../*/*` relative group no
  longer describes a cross-feature reach once files sit one level deeper. Both globs need reworking
  so a sibling-subfolder import passes and another feature's internals still fail.
- **Front-end** — the `.page.tsx` / `.component.tsx` suffixes are mandated by `docs/naming.md` and
  `app/app.router.ts` imports pages by path — both update in this same commit as the moves.
- **Front-end** — `docs/architecture-web.md:26-28` argues *against* type subfolders ("they buy
  nothing at this size") and states the eight-file rule. Rewrite that section to mandate the new
  layout, including the create-only-when-populated rule.
- **Back-end** — none. No API or contract change, so no codegen run.
- **Database** — none.

## Acceptance criteria
- [x] `(unit)` the rewritten architecture test walks `features/capture/` recursively and still fails
      a `.component.tsx` that imports `api/generated`
- [x] `(unit)` the architecture test fails a file importing another feature's internals from the new
      nested depth (`../../character/...`)
- [x] `(unit)` the architecture test still fails a `*.type.ts` that is not typed by the generated
      contract, finding it at its new `types/` depth
- [x] `(unit)` a structure test asserts every subfolder under `features/*` is one of `pages/`,
      `components/`, `utils/`, `types/`, `mocks/`, `hooks/` and contains at least one file
- [x] `(unit)` a structure test asserts every `*.mock.ts`, `*.msw.mock.ts` and `*.harness.tsx` lives
      in its feature's `mocks/`
- [x] `(manual)` `make web-lint` passes with a sibling-subfolder import (`../components/x`) present
      and fails when a file imports `@/features/character/components/x`
- [x] `(manual)` `make check-fast` is green — router imports, path aliases and builds all resolve
- [x] `(manual)` `docs/architecture-web.md` no longer contains the eight-file rule or the argument
      against subfolders

## References
- `packages/web/.oxlintrc.json` — cross-feature import bans by path; the new nesting changes those
  globs. A violation names its doc; the fix is moving code, never adding an override.
- `packages/web/src/features/capture/capture-imports.architecture.test.ts` — the three assertions to
  preserve while changing how files are discovered.
- `packages/web/src/app/app.router.ts` — imports all five pages by explicit path.
- `docs/naming.md` — purpose suffixes are unchanged by this task; only directories move.
- `docs/architecture-web.md` — rewritten by this task.
- Type subfolders split files that change together, which is the known cost being accepted here:
  https://feature-sliced.design/blog/frontend-folder-structure

## Implement with
`/web-feature`
