# 16 — Front-end foundation: UI primitives and feature folders

**Depends on:** — · **Status:** not-started · **Estimate:** 8

## Context
- `packages/web/src/shared/ui/` is empty. Shadcn is configured and its dependencies are installed,
  but no component was ever added, so every screen is a hand-rolled `<table>`. That is the whole
  cause of the line-breaking and the data that will not collapse.
- `features/capture/` holds 14 non-test files against a documented limit of 8. Prefixed filenames
  (`capture-report-*`, `capture-diff-*`) are grouping being faked.

## Technical Details:
- **Front-end** — add the Shadcn primitives the screens actually need: Table, Card, Badge,
  Collapsible, Tooltip. Add `@tanstack/react-table`. They land in `shared/ui/`, which the existing
  `components.json` already aliases.
- **Front-end** — rebuild all four screens on them: `captures.page.tsx`, `capture-report.page.tsx`,
  `capture-diff.page.tsx`, `characters.page.tsx`. Partial adoption means two visual styles.
- **Front-end** — collapsible rows and a horizontally scrolling table container are the two fixes
  for the stated complaints; per-segment detail moves behind expansion rather than being always-on.
- **Front-end** — every feature folder gets subfolders by type: `pages/`, `components/`, `utils/`,
  `types/`, `mocks/`, `hooks/`. **A folder is only created when it has at least one file** — `home/`
  does not get five empty directories.
- **Front-end** — `mocks/` holds `*.mock.ts`, `*.msw.mock.ts` and `*.harness.tsx`. Tests stay
  colocated with their subject inside whichever subfolder it lives in.
- **Front-end** — applies to `capture/`, `character/` and `home/`, not just the oversized one.
- **Dependencies** — `@radix-ui/*` arrives transitively with the Shadcn components;
  `@tanstack/react-table` is a direct add.
- **Back-end** — none. No API or contract change, so no codegen run.
- **Database** — none.

### Technical References:
- `packages/web/components.json` — configured, `aliases.ui` → `@/shared/ui`, never used.
- `class-variance-authority`, `clsx`, `tailwind-merge` are already in `package.json`; no `@radix-ui/*`
  and no `@tanstack/react-table`.
- `features/capture/capture-diff.page.tsx:186-213` — the five-column raw `<table>` that breaks lines,
  and the pattern repeated on every other screen.
- `docs/architecture-web.md` argues *against* type subfolders ("they buy nothing at this size") and
  must be rewritten by this item, along with the eight-file rule it replaces.
- `packages/web/.oxlintrc.json` encodes cross-feature import bans by path — the new nesting changes
  those globs.
- Density guidance (14px/20px body, compact rows, collapsible detail over side-scroll):
  https://www.setproduct.com/blog/data-table-ui-design
- Type subfolders split files that change together, which is the known cost being accepted here:
  https://feature-sliced.design/blog/frontend-folder-structure

## Blockers:
- `features/capture/capture-imports.architecture.test.ts` asserts on the current flat paths and will
  fail on the first move; it has to be rewritten as part of the reorganisation, not after.
- Tailwind v4 is in use with no `tailwind.config.*` — `components.json` has `tailwind.config: ""`.
  Confirm the installed Shadcn components work CSS-variables-only against `src/styles.css` before
  committing to the full rebuild.
- Nine `*.integration.test.tsx` / `*.test.tsx` files assert against the current markup. Rebuilding
  four screens rewrites most of their queries; budget that as the bulk of the work, not the styling.
- The `.page.tsx` / `.component.tsx` suffixes are mandated by `docs/naming.md` and the router in
  `app/app.router.ts` imports pages by path — both need updating in the same commit as the moves.

