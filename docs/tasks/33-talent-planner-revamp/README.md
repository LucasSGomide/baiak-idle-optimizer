# 33 — Talent planner revamp

Tasks for [roadmap 33](../../roadmap/33-talent-planner-revamp.md).

**Both dependencies are `done`** — 10 shipped the planner engine and the placeholder screen, 32
measured six stats and seeded `stat_calibration`. 32 did **not** deliver a conversion between an
additive stat point and a `special_*` effect, and nothing on the horizon will: green and blue stay
two scales, visible as two scales, for the life of this item.

**Order.** 01 → 02 → 03 → 04 is the back-end spine and has to run in that order. **05 is independent
of all of it** and can ship first if the front-end wants unblocking early. 06 needs nothing but the
tree endpoint that already exists, so the two halves can run in parallel up to 07.

Three things the tasks are written to protect, all inherited from the roadmap's blockers:

- **A gateway node must stay reachable.** `attackSpeedPct` measured 0, so a greedy walk over the real
  Paladin tree stalls at Rapid Fire — `stat-calibration-sanity.integration.test.ts` asserts the stall
  on purpose. Task 02's path cost is the answer, and its integration criterion is the proof.
- **Unrated is not zero.** `special_tactics`, `special_momentum` and `special_gift_of_life` score
  nothing and render uncoloured. Dark green means "bad pick"; painting them dark green asserts a
  judgement nobody has made.
- **Notable pricing is uncalibrated even within the green scale.** Sanity-check filter presets
  against the three docs in `builds/` rather than trusting the numbers they produce.

**09 is an amendment, added after 07 shipped.** 07 built a target picker; the roadmap doc was
amended to say there should not be one on this screen, so 09 takes it back out. The endpoint keeps
its target argument — only the planner stops sending one, until doc 44 reinstates a picker beside a
damage prediction that makes a resistance-scaled number readable.

**No Playwright.** A positioned graph with clipboard import is exactly what jsdom covers worst, and
roadmap 10 already left `packages/web/e2e` open as its own decision. No task here scaffolds it.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-filter-presets.md) | Filter presets | back-end | — | 8/8 | done |
| [02](02-path-cost-node-scoring.md) | Path-cost node scoring on the green scale | back-end | 01 | 10/10 | done |
| [03](03-special-effect-scoring.md) | Special-effect scoring on the blue scale | back-end | 02 | 9/9 | done |
| [04](04-tree-score-endpoint.md) | Tree score endpoint with an optional target | back-end | 02, 03 | 10/10 | done |
| [05](05-build-code-import-endpoint.md) | Build code import endpoint | back-end | — | 6/6 | done |
| [06](06-positioned-graph-tree.md) | Positioned graph tree screen | front-end | — | 7/7 | done |
| [07](07-worth-it-colouring.md) | Worth-it colouring, filter and target pickers | front-end | 04, 06 | 9/9 | done |
| [08](08-import-ui.md) | Import: paste a code, or load from my character | front-end | 05, 06 | 6/6 | done |
| [09](09-drop-target-picker.md) | Drop the target picker from the planner | front-end | 07 | 6/6 | done |
