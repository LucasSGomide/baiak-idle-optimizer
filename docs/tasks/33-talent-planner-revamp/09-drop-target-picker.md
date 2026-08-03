# 09 — Drop the target picker from the planner

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** front-end · **Depends on:** 07

## Context

- Amendment to 33, after 07 shipped. Task 07 built a target picker; the roadmap doc now says
  **no target picker on this screen**, and this task removes it.
- A resistance-scaled score only means something when the screen can show what it buys.
  `explorations/07` measured a 90%-resist monster taking a **tenth** of the damage a 0%-resist one
  does, and nothing on the planner communicates a swing that large — so a target-scaled ranking
  reads as authoritative while being unreadable. Flat weights are the honest default until doc 44
  reinstates a picker next to a damage prediction.
- The removal is front-end only. The endpoint keeps taking `huntId`/`monsterId`; the planner
  simply stops sending either, which is the API's documented no-target path.
- `/planner/target` is a different screen and is **untouched** — `target-context.page.tsx`,
  `context-picker.component.tsx` and `target-context-summary.component.tsx` all stay.

## Technical details

- **Front-end** — **no target picker on this screen.** Scoring runs flat: the API's target argument
  stays, but nothing on the planner sets it, so element weights are unscaled until doc 44 reinstates
  a picker where a resistance-scaled number actually means something. `/planner/target` is untouched
  and remains its own route.
- **Front-end** — the screen must say the scoring is target-agnostic, since `explorations/07` shows
  a 90%-resist monster takes a tenth of the damage a 0%-resist one does.
- **Front-end** — the page owns every query; with no target picker, the planner's
  `useTargetContextControllerTargets` read and the `target` state both go, and the scores query key
  loses its target member.
- **Front-end** — the screen must state, in plain words next to the legend, that green and blue are
  not comparable, which specials are unrated and why, and that the score is a ranking rather than a
  damage figure. The target-agnostic sentence joins that copy, not a tooltip.

## Acceptance criteria

- [x] `(unit)` the planner's controls render a filter picker and no target control — no element
      labelled `Target` anywhere in the planner page's tree
- [x] `(integration)` the scores request carries `filterKey` and neither `huntId` nor `monsterId`,
      whatever the targets endpoint would have returned (MSW)
- [x] `(integration)` the planner issues no request to the targets endpoint at all
- [x] `(unit)` the legend states the score is target-agnostic and that resistance swings it by up to
      an order of magnitude
- [x] `(unit)` `/planner/target` still renders its picker and summary unchanged
- [x] `(unit)` `planner-calculation.architecture.test.ts` passes unchanged

## References

- `packages/web/src/features/planner/components/score-controls.component.tsx` — holds both pickers;
  the Target `<select>` and its `onTargetChange` prop are what go.
- `packages/web/src/features/planner/utils/score-target.util.ts` — `encodeScoreTarget`,
  `decodeScoreTarget`, `toScoreTargetRequest`; dead once the picker is gone.
- `packages/web/src/features/planner/pages/talent-planner.page.tsx` — `target` state, the
  `talent-scores` query key, and the `useTargetContextControllerTargets` read.
- `packages/web/src/features/planner/pages/target-context.page.tsx` — the route that keeps its
  target picker; do not touch it or its components.
- `docs/explorations/07` — the resistance law behind the target-agnostic warning.
- `docs/roadmap/44-damage-and-survivability-prediction.md` — where a picker returns.
- `docs/architecture-web.md`, `docs/naming.md`.

## Implement with

`/web-feature`
