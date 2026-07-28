# 02 — Shadcn primitives in shared/ui

**Roadmap:** [16](../../roadmap/16-front-end-foundation.md) · **Scope:** front-end · **Depends on:** 01

## Context
- `packages/web/src/shared/ui/` is empty. Shadcn is configured and its dependencies are installed,
  but no component was ever added, so every screen is a hand-rolled `<table>`.
- Four screen rebuilds depend on these, so the Tailwind v4 question is answered once, here.

## Technical details
- **Front-end** — add the Shadcn primitives the screens actually need: Table, Card, Badge,
  Collapsible, Tooltip. They land in `shared/ui/`, which the existing `components.json` already
  aliases (`aliases.ui` → `@/shared/ui`).
- **Front-end** — add `@tanstack/react-table` as a direct dependency.
- **Front-end** — Tailwind v4 is in use with **no `tailwind.config.*`**; `components.json` has
  `tailwind.config: ""`. Confirm the installed components work CSS-variables-only against
  `src/styles.css` before the rebuild tasks start. Whatever `:root` / `.dark` variable block the
  primitives need is added to `src/styles.css` in this task.
- **Front-end** — density target: 14px/20px body, compact rows, collapsible detail preferred over
  side-scroll. Set that here so four screens inherit it rather than each picking its own.
- **Front-end** — `shared/lib/class-name.util.ts` already exists; Shadcn's generated files import a
  `cn` helper by a different path. Point them at the existing util rather than adding a second one.
- **Front-end** — `.oxlintrc.json` bans `api/generated` imports from `src/shared/**`. Primitives
  render from props only; that rule must stay green without an override.
- **Back-end** — none. No API or contract change, so no codegen run.
- **Database** — none.

## Acceptance criteria
- [x] `(unit)` Table, Card and Badge each render their children and apply their variant class names
- [x] `(unit)` Collapsible renders its content only after the trigger is activated
- [x] `(unit)` Tooltip renders its content on focus and is reachable by keyboard
- [x] `(unit)` a table built with `@tanstack/react-table` renders one row per data item with the
      declared column headers
- [x] `(unit)` every primitive resolves `cn` from `shared/lib/class-name.util.ts` — no second helper
      exists under `shared/`
- [x] `(manual)` the primitives render styled with no `tailwind.config.*` present — CSS variables in
      `src/styles.css` only
- [x] `(manual)` `make check-fast` is green and `make web-lint` reports no `shared/**` import of the
      generated client
- [x] `(manual)` `@tanstack/react-table` is a direct dependency in `packages/web/package.json`.
      `@radix-ui/*` could not arrive transitively as this criterion assumed: pnpm's isolated
      `node_modules` does not expose a transitive package to an import, so the three packages the
      primitives import (`react-collapsible`, `react-tooltip`, `react-slot`) are direct
      dependencies — which is also what the Shadcn CLI would have written

## References
- `packages/web/components.json` — configured, `aliases.ui` → `@/shared/ui`, never used.
- `class-variance-authority`, `clsx`, `tailwind-merge` are already in `package.json`; no
  `@radix-ui/*` and no `@tanstack/react-table`.
- `packages/web/src/shared/lib/class-name.util.ts` — the existing `cn`.
- `packages/web/src/styles.css` — the only place theme variables can live.
- `packages/web/.oxlintrc.json` — the `src/shared/**` generated-client ban.
- Density guidance (14px/20px body, compact rows, collapsible detail over side-scroll):
  https://www.setproduct.com/blog/data-table-ui-design

## Implement with
`/web-feature`
