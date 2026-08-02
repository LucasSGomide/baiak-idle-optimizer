# 07 — Worth-it colouring, filter and target pickers

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** front-end · **Depends on:** 04, 06

## Context

- This is the core interaction, and the reason 33 is a revamp rather than a polish pass: the screen
  should answer "given what I care about, which node do I buy next" **on the tree, as colour,
  recomputed on every click**.
- Today the answer is a side panel listing next points, and it silently ranks against `targets[0]`
  — a hunt the user never picked and cannot see (`talent-planner.page.tsx:36`). The filter and the
  target both become explicit, visible controls.
- Two scales reach the screen and they are **not comparable**. The screen has to say so in plain
  words rather than hoping the colours read as different.
- Adding a filter must never touch this package: the picker renders whatever the presets endpoint
  returns.

## Technical details

- **Front-end** — the API returns the tier; the screen maps tier → class. Normalising scores or
  walking prerequisite costs client-side is arithmetic over a rule and
  `planner-calculation.architecture.test.ts` already fails the build for it (non-negotiable 9).
- **Front-end** — colour tier, kind and lock state are all classes on the same button, added to the
  graph task 06 built. Additive nodes take the green ramp, `special_*` nodes the blue one, unrated
  nodes no colour at all.
- **Front-end** — the filter picker lists the presets the API returns for the selected vocation
  (vocation-specific plus the five objectives); it holds no filter list of its own.
- **Front-end** — the target picker offers **no target** as the default, then each hunt and that
  hunt's declared stage boss where one exists. The current silent `targets[0]` behaviour goes.
- **Front-end** — affordability is shown per node, separately from colour: maxing every DPS-relevant
  Paladin small costs 2,350 points against ~300 at level 300, so the cheap smalls never run out and
  a top-ranked node the budget cannot reach must read as such.
- **Front-end** — the screen must state, in plain words next to the legend, that green and blue are
  not comparable, which specials are unrated and why, and that the score is a ranking rather than a
  damage figure.

## Acceptance criteria

- [x] `(unit)` a node's colour class is derived from the tier the API returned — no normalising,
      bucketing or min/max over scores anywhere in the feature folder
- [x] `(unit)` an additive node takes a green class, a `special_*` node a blue one, and an unrated
      node no colour class at all — unrated never renders as the bottom of the green ramp
- [x] `(integration)` changing the filter refetches the scores and repaints the tree, and the picker
      lists exactly the presets the API returned for that vocation (MSW)
- [x] `(integration)` the target picker defaults to no target, and offers each hunt plus its stage
      boss where `stageBossMonsterId` is set; picking one refetches
- [x] `(integration)` ranking a node repaints the tree — the scores are recomputed on every click,
      keyed on the allocation
- [x] `(unit)` a node the budget cannot afford is marked as such even when it carries a top colour
      tier
- [x] `(unit)` the legend states that green and blue are not comparable, names the unrated specials
      and why, and says the score is a ranking rather than a damage figure
- [x] `(unit)` `unverifiedFields` from the response is surfaced on the screen rather than dropped
- [x] `(unit)` `planner-calculation.architecture.test.ts` passes unchanged

## References

- `packages/web/src/features/planner/pages/talent-planner.page.tsx:36` — `targets.data?.targets[0]`,
  the silent target this replaces; and the page's rule that it owns every query while components
  render from props.
- `packages/web/src/features/planner/components/marginal-ladder.component.tsx` — the side panel this
  demotes or removes; decide explicitly rather than leaving two rankings on screen.
- `packages/web/src/features/planner/planner-calculation.architecture.test.ts` — the greps that fail
  the build, including any `.reduce(` in the feature folder.
- `packages/web/src/features/planner/components/context-picker.component.tsx` — an existing picker
  over `listTargets`; reuse its shape for the target picker.
- Roadmap 33's blockers, which the legend copy has to be honest about: green and blue have **no
  measured conversion**; `special_execute` rests on a permanent assumption; `special_tactics` is
  undocumented; notable pricing is uncalibrated even within the green scale.
- Non-negotiable 9 — rule-shaped calculation belongs to the API.
- `docs/architecture-web.md`, `docs/naming.md`.

## Implement with

`/web-feature`
