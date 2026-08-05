# 01 — Shared multi-select primitive

**Roadmap:** [47](../../roadmap/47-boss-filter-and-grid-polish.md) · **Scope:** front-end · **Depends on:** —

## Context
- The bosses filter bar needs two multi-select dropdowns and the repo has no primitive for one.
  Radix `Select` (`packages/web/src/shared/ui/select.tsx`) is single-select by construction.
- Building it once, alone, is what lets tasks 02 and 03 be pure feature edits.
- The native `<select>` is not an option here for the same reason it was dropped everywhere else:
  `select.tsx:6-18` documents that native `<option>` renders white-on-white under the dark theme
  and accepts almost no styling.

## Technical details
- **Dependencies** — add `@radix-ui/react-dropdown-menu`. It ships `CheckboxItem`, so checked
  state, roving focus, escape/outside-click and the portal come for free. Same Radix stack already
  in `packages/web/package.json`.
- **Front-end** — new `packages/web/src/shared/ui/multi-select.tsx`: a trigger summarising the
  selection, a checkbox list of options, an explicit clear action. Controlled — takes `value: T[]`
  and `onChange(next: T[])`, owns no selection state.
- **Front-end** — the trigger summary must not overflow a three-column filter bar. Show the single
  label when one item is picked, and a count (`3 selected`) beyond that. The placeholder shows when
  the selection is empty.
- **Front-end** — style from the same tokens `select.tsx` uses: `bg-background`/`text-foreground` on
  the trigger, `bg-popover`/`text-popover-foreground` on the floating list. The list is a layer, not
  page background — that pairing is the whole point.
- **Front-end** — the trigger is labellable from outside, so a caller's `<label>` names it and tests
  can find it by accessible name.
- **Front-end** — no new file suffix. `multi-select.tsx` matches the existing unsuffixed shadcn-style
  primitives (`select.tsx`, `card.tsx`, `badge.tsx`), not the `*.component.tsx` feature convention
  (non-negotiable 8).
- **Front-end** — `ui-primitives.test.tsx:176-188` scans every non-test file in `shared/ui/` and
  fails any that calls `cn(` without importing it from `@/shared/lib/class-name.util`. The new file
  is in scope from the moment it lands.

## Acceptance criteria
- [x] `(unit)` the trigger shows the placeholder when nothing is selected
- [x] `(unit)` the trigger shows the single option's label when exactly one is selected
- [x] `(unit)` the trigger shows a count, not a joined list, when more than one is selected
- [x] `(unit)` opening the list and clicking an unselected option calls `onChange` with it appended
- [x] `(unit)` clicking a selected option calls `onChange` with it removed
- [x] `(unit)` the clear action calls `onChange` with an empty array
- [x] `(unit)` each option exposes its checked state to assistive tech (`role="menuitemcheckbox"`,
      `aria-checked`)
- [x] `(unit)` a caller's `<label>` makes the trigger findable by accessible name

## References
- `packages/web/src/shared/ui/select.tsx` — the token choices and the docblock explaining why native
  dropdowns were dropped. Mirror both.
- `packages/web/src/shared/ui/ui-primitives.test.tsx` — where a shared primitive's spec lives; add
  a `describe('MultiSelect')` block there rather than a new file. Its `cn` convention cases at
  `:162-188` already police the new file.
- `packages/web/src/features/planner/components/context-picker.component.tsx` — how a Radix dropdown
  is wired in this codebase.
- `packages/web/vitest.setup.ts:56-74` — the `ResizeObserver` and Pointer Events stubs Radix needs
  under jsdom. Already present; no new plumbing.
- `packages/web/src/features/planner/components/context-picker.component.test.tsx:9-16` — the
  open-then-assert pattern a portal-rendered list forces on tests.
- [docs/architecture-web.md](../../architecture-web.md) — shared UI vs feature components.
- [docs/naming.md](../../naming.md) — the closed file-suffix list.

## Implement with
`/web-feature`
