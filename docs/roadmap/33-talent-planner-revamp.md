# 33 — Talent planner revamp: node graph, worth-it filters, import

**Depends on:** 10, 32 · **Status:** done · **Estimate:** 9

## Context
- Doc 10 shipped the planner's engine and a placeholder screen. The screen renders every node as a
  card in a flat per-tier list with `+`/`−` buttons, discarding the `col` and `requires` data it is
  handed, so a 41-node tree reads as six unrelated lists and the shape of the tree is invisible.
- The ranking exists but is unreachable: the marginal ladder is a side panel listing next points,
  and it silently ranks against `targets[0]` — a hunt the user never picked and cannot see.
- What the screen should answer is "given what I care about, which node do I buy next" — asked
  *on the tree*, as colour, recomputed on every click. That is the core interaction, and it is why
  this is a revamp rather than a polish pass.
- Import closes the loop: export already emits a `BT1-` code, and `BuildCode.parse` already decodes
  one, but nothing exposes decoding, so a build can leave the app and never come back.

## Technical Details:
- **Back-end** — a per-node score endpoint: for a vocation, level, held allocation, filter and
  optional target, every node gets a score, a colour tier and an affordability state. The ladder
  scores only *legal next points*; this scores the whole tree including locked nodes, which is what
  makes a gradient possible.
- **Back-end** — score is **path cost**: value gained ÷ (incremental rank cost + cheapest unmet
  prerequisite chain). Per-node greedy is not enough — Divine Caldera sits behind `p_leech`
  (lifeLeech) and `p_pace` (expPct), both weighted zero under a DPS filter, so greedy never unlocks
  the node the hand-built ladder calls core. Path cost reaches it for one extra point.
- **Back-end** — filters are **seeded vocation presets**, each a named weight map over stat keys:
  Knight physical / tank / sustain / crit · Paladin holy / physical / crit / attack speed /
  survivability / farming · Sorcerer fire / energy / death / spell power / mana sustain · Druid
  earth / ice / spell power / healing / farming · Monk physical / holy / crit / tank / avoidance.
  The five existing `PlannerObjective` values stay available to every vocation. Adding a filter must
  never touch `packages/web`.
- **Back-end** — the target is **optional and explicit**, and the endpoint keeps taking one. With no
  target, element weights are flat; with one, `weightFor` scales them by measured resistance as it
  does today.
- **Front-end** — **no target picker on this screen.** Scoring runs flat: the API's target argument
  stays, but nothing on the planner sets it, so element weights are unscaled until doc 44 reinstates
  a picker where a resistance-scaled number actually means something. `/planner/target` is untouched
  and remains its own route. The screen must say the scoring is target-agnostic, since
  `explorations/07` shows a 90%-resist monster takes a tenth of the damage a 0%-resist one does.
- **Back-end** — **two scales, never merged before 32 lands.** Additive stat nodes score on the
  green scale, `special_*` nodes on a separate blue one. Doc 32 exists because there is no measured
  conversion between them; painting both green would be the confidently-wrong ranking doc 10 rejects.
- **Back-end** — special-effect modelling: `special_precision` ≈ +X% output; `special_slash` /
  `special_chain` = per-hit share × (`concurrentTargets` − 1), straight off the target context;
  `special_element_pierce` composes exactly with the proven resistance law; `special_dodge` ≈
  1/(1−p) EHP; `special_execute` ≈ 40% × 25% under a flat-damage-over-the-fight assumption named in
  `unverifiedFields`. `special_tactics`, `special_momentum` and `special_gift_of_life` score
  **nothing** and render uncoloured — dark green means "bad pick", and unrated is not that.
- **Back-end** — an import endpoint taking a `BT1-` string alone. The code carries the vocation
  letter and the level, so it needs no path parameter; `BuildCode.parse` + `toAllocation` already do
  the work and already reject an over-max digit rather than clamping it.
- **Front-end** — the tree is a positioned graph, not lists: one absolutely-positioned wrapper, node
  buttons at `left`/`top` derived from `col`/`tier`, and one `<svg>` behind them holding a `<line>`
  per `requires` edge, trimmed to stop at the node radius. Colour tier, kind and lock state are all
  classes on the same button.
- **Front-end** — the API returns the tier; the screen maps tier → class. Normalising scores or
  walking prerequisite costs client-side is arithmetic over a rule and
  `planner-calculation.architecture.test.ts` already fails the build for it (non-negotiable 9).
- **Front-end** — an "import from my character" action seeding the allocation from the latest
  snapshot's talents, alongside the paste-a-code box. `SnapshotTalentResponseDto` already exists.
- **Front-end** — the screen must state, in plain words next to the legend, that green and blue are
  not comparable, which specials are unrated and why, and that the score is a ranking rather than a
  damage figure.
- **Database** — none. No `saved_build` table: the `BT1-` code is the save format.
- **Seeders** — the filter presets, seeded as reference data.

### Technical References:
- Scraped `baiakidle.com/#/build` (2026-07-31): 616×936 absolute wrapper, one `<svg>` with 66
  `<line class="bsim-edge">`, 43 `<button class="bsim-node …">`; class vocabulary is
  `small | notable | capstone` × `available | locked`; smalls 25px, notables 45px; each node carries
  a `0/10` rank counter. No graph library involved.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `weightFor` already scales
  element damage by resistance; `FLAT_WEIGHTS` is the constant filter presets generalise.
- `packages/api/src/domain/value-object/marginal-ladder.vo.ts:40` — states outright that only legal
  next points appear; the tree gradient is the deliberate opposite and needs its own read.
- `packages/api/src/domain/value-object/target-context.vo.ts:42` — `concurrentTargets` is `maxAlive`
  for a hunt and 1 for a monster; this is the whole input for cleave and chain scoring.
- `packages/api/src/domain/value-object/build-code.vo.ts:45` — `parse`, and `toAllocation` at :103,
  which rejects an over-max digit rather than clamping.
- `packages/api/src/domain/value-object/talent-tree.vo.ts:78` — budget is the level, one point per
  level, which is what makes affordability a first-class node state.
- `packages/web/src/features/planner/components/talent-tree.component.tsx:29` — the flat tier lists
  this replaces.
- Maxing every DPS-relevant Paladin small costs 2,350 points against ~300 at level 300; the cheap
  smalls never run out, which is why affordability has to be shown rather than inferred from colour.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — 40 distinct effect keys across all five
  trees, 26 nodes carrying a `special_*`.

## As built
- **The target picker shipped and was then removed.** Task 07 built it as planned; using it showed
  the problem — a resistance-scaled ranking silently drives every colour on screen, and this screen
  has no way to show what that bought. `explorations/07`'s order-of-magnitude swing is too large to
  leave implicit. Task 09 took it back out and the legend now says the score is target-agnostic. The
  endpoint kept its target argument, so reinstating a picker in 44 is a front-end change only.
- **The score endpoint had to score an illegal allocation.** It was written to refuse one, mirroring
  the marginal ladder. That cost a real user their whole screen: a Paladin loaded from their own
  character holds `p_blessed` with no `p_ward`, which the client's own node data calls impossible.
  Lossy capture, a respec the game allowed, or a `req` the game does not enforce — the planner
  cannot be what decides. Every term in the gradient is per node and stays well defined, so it
  scores; `/evaluation` remains the one endpoint that answers legality.
- **Five tier bands are the wrong unit for colour.** They are right for words — a tooltip says
  "strong on the stat scale" — but the eye reads a smooth ramp far better than it discriminates
  between adjacent swatches. `intensityFor` was added *alongside* `tierFor` rather than replacing
  it, on Path of Building's `sqrt(score/best × 1.5)` curve.
- **Geometric tier floors were needed before that.** Linear floors let one dominant node flatten
  everything below it into the bottom band, which read as "the filter values nothing here".
- **`stat_calibration` measuring `attackSpeedPct` at 0 was the whole justification for path cost.**
  The greedy walk stalls at Rapid Fire, a gateway node; the integration test asserts the stall on
  purpose so the path-cost answer cannot silently regress.

## Blockers:
- **Doc 32 is the hard gate for one green scale.** Until the A/B runs calibrate `atkPct` against
  `dmg_holy`, green and blue cannot merge. Shipping before 32 means shipping two scales permanently
  visible to the user; merging them later is a UI change, not a re-architecture.
- **Notable pricing is uncalibrated even within the green scale.** The greedy simulation buys its
  first Paladin notable at level 371 against `docs/knowledge-base/builds/rp-183-divine-hybrid-spear-shield.md:95`'s
  ~300. Until 32 lands, filter presets should be sanity-checked against the three docs in `docs/knowledge-base/builds/`
  rather than trusted.
- **A greedy allocator cannot stay naive once weights are measured.** 32's task 03 shipped the
  calibration, and `attackSpeedPct` measured **0** — so a walk ranking purely on score now **stalls
  at Rapid Fire**, a gateway node the tier above depends on
  (`stat-calibration-sanity.integration.test.ts` asserts this). The flat table only got past it by
  scoring it 1 without evidence. Whatever this item builds needs lookahead or a path cost: a node
  worth nothing on its own but required to reach something valuable must still be reachable.
- **`special_execute` cannot be measured, only assumed.** `combat-event.entity.ts:21` records
  `killed` but never the target's remaining HP, so time-in-execute-window is unrecoverable from any
  capture, existing or future. The flat-damage assumption is permanent unless the capture shape
  changes.
- **`special_tactics` is undocumented.** `nodes.json` says "+100 tactics levels per rank" and
  nothing in `docs/knowledge-base/wiki/` says what a tactics level does. It stays unscored regardless of 32.
- **No Playwright.** Doc 10 already left this open; a positioned graph with drag/zoom and clipboard
  import is exactly the surface jsdom covers worst. Scaffolding `packages/web/e2e` is its own
  decision (doc 10, "Left open").
