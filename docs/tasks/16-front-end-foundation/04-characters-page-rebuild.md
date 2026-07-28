# 04 — characters.page on the primitives

**Roadmap:** [16](../../roadmap/16-front-end-foundation.md) · **Scope:** front-end · **Depends on:** 02

## Context
- `characters.page.tsx` and the 180-line `character-state-panel.component.tsx` are hand-rolled
  markup, and the panel is the densest always-on block in the app.
- Partial adoption across the four screens means two visual styles, so this one is not skipped.

## Technical details
- **Front-end** — rebuild `characters.page.tsx` and `character-state-panel.component.tsx` on Card,
  Badge, Collapsible and Tooltip from `shared/ui/`. No raw `<table>` element survives.
- **Front-end** — per-character detail (equipment, imbuements, talents, stats) moves behind
  expansion rather than being always-on; the panel shows a summary until opened.
- **Front-end** — vocation, tier and imbuement values read as Badges; anything abbreviated to fit
  gets a Tooltip rather than being truncated silently.
- **Front-end** — `characters.page.integration.test.tsx` and
  `character-state-panel.component.test.tsx` assert against the current markup; rewriting their
  queries is the bulk of this task. Detail now hidden behind expansion must be asserted *after* the
  trigger is activated, not on first render.
- **Front-end** — the page keeps reaching the generated client directly; the panel keeps rendering
  from props. The `.oxlintrc.json` component ban must stay green without an override.
- **Back-end** — none. No API or contract change, so no codegen run.

## Acceptance criteria
- [x] `(unit)` `character-state-panel` renders the summary row without its detail sections on first
      render
- [x] `(unit)` `character-state-panel` reveals equipment, imbuement and talent detail after its
      trigger is activated
- [x] `(unit)` `character-state-panel` still renders from props alone — no generated-client import
- [x] `(integration)` `characters.page` renders one card per character returned by the MSW handler
- [x] `(integration)` `characters.page` renders its empty state when the handler returns no
      characters
- [x] `(manual)` no content is clipped or line-broken at a 1280px and a 768px viewport

## References
- `packages/web/src/features/character/pages/characters.page.tsx` and
  `components/character-state-panel.component.tsx` — the subjects (paths after task 01).
- `packages/web/src/features/character/mocks/character.msw.mock.ts` — the handlers the integration
  tier runs against.
- `packages/web/.oxlintrc.json` — `src/**/*.component.tsx` may not import the generated client.
- Density guidance (14px/20px body, compact rows, collapsible detail over side-scroll):
  https://www.setproduct.com/blog/data-table-ui-design

## Implement with
`/web-feature`
