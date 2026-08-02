# 06 — Positioned graph tree screen

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** front-end · **Depends on:** —

## Context

- `talent-tree.component.tsx:29` renders every node as a card in a flat per-tier list with `+`/`−`
  buttons, **discarding the `col` and `requires` data the API already hands it**. A 41-node tree
  reads as six unrelated lists and the shape of the tree is invisible.
- This slice replaces the geometry and nothing else: positions, edges, node sizes, lock state, rank
  counters. Colour, filters and the target picker are task 07, deliberately — the graph should be
  reviewable before score semantics ride on it.
- The API already returns everything needed: `tier`, `col`, `kind`, `cost`, `maxRank` and `requires`
  are all on `TalentNodeResponseDto` today.
- Nothing here computes a rule. The point total, legality and the import code stay API answers
  (non-negotiable 9), and `planner-calculation.architecture.test.ts` fails the build for a slip.

## Technical details

- **Front-end** — the tree is a positioned graph, not lists: one absolutely-positioned wrapper, node
  buttons at `left`/`top` derived from `col`/`tier`, and one `<svg>` behind them holding a `<line>`
  per `requires` edge, trimmed to stop at the node radius. Colour tier, kind and lock state are all
  classes on the same button.
- **Front-end** — the scraped reference (`baiakidle.com/#/build`, 2026-07-31): 616×936 absolute
  wrapper, one `<svg>` with 66 `<line class="bsim-edge">`, 43 `<button class="bsim-node …">`; class
  vocabulary is `small | notable | capstone` × `available | locked`; smalls 25px, notables 45px;
  each node carries a `0/10` rank counter. **No graph library involved** — do not add one.
- **Front-end** — lock state is what the API's evaluation already tells the screen. A locked node is
  rendered, positioned and readable; it is not hidden and not disabled out of the tab order.
- **Front-end** — layout arithmetic over `col`/`tier` is presentation and is fine. Arithmetic over
  `cost` or `rank` is not, and the architecture test greps for it — including any `.reduce(` in the
  feature folder and any `BT1-` literal.

## Acceptance criteria

- [ ] `(unit)` a node renders at a position derived from its `col` and `tier`, and two nodes in the
      same tier with different `col` render at different horizontal positions
- [ ] `(unit)` one `<line>` is rendered per `requires` entry, and a node with an empty `requires`
      contributes none — a tree with 66 edges renders 66 lines
- [ ] `(unit)` a node button carries its `kind` and its lock state as classes, and a notable renders
      at the larger size than a small
- [ ] `(unit)` every node shows a held/max rank counter reading straight off the allocation and the
      API's `maxRank`
- [ ] `(unit)` a locked node is still rendered and still focusable — lock is conveyed, not hidden
- [ ] `(integration)` clicking a node ranks it and the point totals shown come back from the
      evaluation endpoint (MSW), with no client-side total
- [ ] `(unit)` `planner-calculation.architecture.test.ts` passes unchanged — no cost or rank
      arithmetic, no `.reduce(`, no `BT1-` literal anywhere in the feature folder

## References

- `packages/web/src/features/planner/components/talent-tree.component.tsx:29` — the flat tier lists
  this replaces, and its doc comment on why no client-side running cost.
- `packages/web/src/features/planner/planner-calculation.architecture.test.ts` — the greps that fail
  the build; deliberately crude, and the rule is absolute rather than nuanced.
- `packages/api/src/entry-point/http/dto/talent-tree-response.dto.ts` — `tier` and `col` are labelled
  presentation-only and are already on the wire; `requires` is **ANY-of**, one ranked entry unlocks.
- Scraped `baiakidle.com/#/build` (2026-07-31) — the geometry, class vocabulary and node sizes above.
- `packages/web/src/features/planner/pages/talent-planner.page.tsx` — the page owns every query; the
  tree renders from props (`docs/architecture-web.md`, Data access).
- Non-negotiable 9 — the front-end is dumb: formatting and trivial reduces only.
- **No Playwright.** A positioned graph is exactly the surface jsdom covers worst; scaffolding
  `packages/web/e2e` is its own decision (roadmap 10, "Left open") and is **not** in this slice.
- `docs/architecture-web.md`, `docs/naming.md`.

## Implement with

`/web-feature`
