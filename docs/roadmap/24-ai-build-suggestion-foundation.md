# 24 — AI build suggestion: foundation

**Depends on:** 03, 05, 06, 16 · **Status:** not-started · **Estimate:** 9

## Context
- Every planner in this roadmap answers one question in isolation — which talents, which gear, which
  rotation. A player asking "what should I run in this hunt" wants those answered *together*, as one
  coherent build, and the reasoning that ties them together is judgement, not arithmetic.
- That judgement is what an LLM is for. Everything around it is not: an LLM cannot be trusted with a
  legal talent allocation, a build code, or an item that exists. So the split is fixed —
  **the model picks, deterministic code validates**, and nothing reaches the screen that the API has
  not proved.
- This item builds none of the sections. It builds what all of them share: the model call, the
  prompt, the response envelope, the validation loop, and the screen. Docs 25–29 each add exactly one
  section on top.
- The envelope has to be **section-additive from day one**. If the talents section defines a schema
  that the rotation section has to rewrite, every section is a breaking change to the front-end and
  to the prompt. Sections are independently-present, independently-validated keys.
- **One call returns every section that exists, not one call per section.** The sections genuinely
  interact — an earth-damage talent branch, an `elementalBond` earth weapon and an earth-focused
  resistance plan are one decision, and splitting them means each is reasoned without the others.

## Technical Details:
- **Back-end** — an Anthropic adapter under `infrastructure/adapter/` over the official
  `@anthropic-ai/sdk`. No LangChain: the fixed JSON structure is `output_config.format` with a
  `json_schema`, which is the feature the wrapper would have been imported for.
- **Back-end** — model `claude-opus-5`, adaptive thinking, streaming off for the first cut. The model
  id and effort are read through the package's `config` module, never `process.env` at a call site
  (non-negotiable #4).
- **Back-end** — prompt assembly is ordered for prompt caching: stable reference sections first (the
  vocation's talent tree, the hunt's monster profile, the item catalog slice), volatile inputs last
  (the chosen snapshot, hunt and goal). A `cache_control` breakpoint sits at the end of the stable
  prefix. Interpolating anything per-request into the prefix invalidates the whole cache silently.
- **Back-end** — the response envelope: one optional key per section, each carrying its own
  `rationale`. A section absent from the response is not an error; a section present and invalid is.
- **Back-end** — a **validate-and-retry loop**. The model's proposal goes through the owning feature's
  deterministic validator; a rejection is fed back as a repair instruction with the named violations,
  bounded by a retry cap. Exhausting the cap returns the sections that did validate, not a failure.
- **Back-end** — the goal is **vocation-scoped**. A Knight can be tank, dps or balanced but never
  healer; a Druid's "tank" is really sustain. One exposed `BuildGoal` enum with a shared `enumName`
  (gotcha #2) covers the union; a seeded `vocation_goal(vocation, goal)` table says which goals each
  vocation offers, so adding or renaming one for a single vocation is data, not code.
- **Back-end** — a hunt-level capture aggregation DAO. Reports today are per-capture
  (`capture-report.dao.ts`); the prompt needs combat analytics rolled up across **every** capture
  recorded in the selected hunt. Read-only, bespoke shape, so a DAO and not a repository
  (non-negotiable #7).
- **Database** — `vocation_goal` and its migration and seeder. No table stores suggestions; a
  suggestion is derived and reproducible from `(snapshot, hunt, goal)`.
- **Front-end** — a build suggestion page in the existing `planner/` feature folder (doc 06 as-built),
  with snapshot, hunt and goal pickers reusing doc 06's context picker. The goal picker offers only
  the goals the selected snapshot's vocation allows.
- **Front-end** — the page renders whatever sections the response carries and nothing more, so docs
  25–29 add a panel without touching it. It computes nothing (non-negotiable #9).
- **Dependencies** — `@anthropic-ai/sdk`.
- **Seeders** — `reference/vocation-goals.seeder.ts`.

### Technical References:
- `packages/api/src/domain/value-object/planner-objective.enum.ts` — doc 06's shared objective
  (`dps | sustain | ehp | xp_per_hour | gold_per_hour`). `BuildGoal` is the player-facing,
  vocation-scoped vocabulary; it maps onto this, and this stays the objective every deterministic
  planner takes.
- `packages/api/src/domain/value-object/target-context.vo.ts` — the hunt's resistance profile,
  incoming damage mix, effective HP and expected fight duration go into the prompt verbatim, including
  `unverifiedFields`. An uncertain number must reach the model labelled uncertain.
- `packages/api/src/application/dao/capture-report.dao.ts` — per-capture today; the hunt-level roll-up
  is new.
- Doc 06 as-built: the front-end landed as a `planner/` feature with its own
  `planner-imports.architecture.test.ts`; every later planner screen joins it.
- Doc 06 as-built: response shaping goes through an `entry-point/http/mapper/`, not a static DTO
  factory — doc 17 flagged two of those as drift and nothing should add a third.
- `docs/gotchas.md` #2 (`enumName`), #3 (no Drizzle in domain), #4 (no use case imports another).
- Non-negotiable #4 (env only through `config`), #5 (built-in Nest exceptions), #6 (`new Logger(X.name)`,
  structured context, never `console.*`), #7 (DAO for bespoke read shapes), #9 (dumb front-end).
- `make codegen` re-emits `openapi.json` and the web client; both committed, CI fails if stale.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.** The shape came out of a
  design conversation, not a stress test, and it is the item every other AI item inherits from.
- **The per-vocation goal list is deliberately unresolved.** Knight tank/dps/balanced and Druid
  sustain/dps/balanced are illustrative, not decided. The nuances are per class and want their own
  pass before the enum and the seeded rows are written.
- Retry cap, and what a partially-valid response looks like on the screen.
- Whether a rejected section should be retried alone or the whole call re-run.

## Blockers:
- **Cost per request is unknown** until the prompt is real. A hunt's full monster profile plus a
  vocation's tree plus a filtered item slice is a large stable prefix — cheap with caching, expensive
  without. Measure with `count_tokens` before wiring a screen that fires on every picker change.
- No API key handling exists in the repo yet; `ANTHROPIC_API_KEY` is the first secret the API needs
  beyond `BAIAK_TOKEN`.
