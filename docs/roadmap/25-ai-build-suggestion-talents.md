# 25 — AI build suggestion: talents

**Depends on:** 10, 24 · **Status:** not-started · **Estimate:** 6

## Context
- The first section of the AI build suggester, and the one that proves the whole pattern: the model
  proposes a talent allocation for the selected hunt and goal, and deterministic code proves it legal
  before anyone sees it.
- An LLM cannot be trusted here. A build tree is a rank map constrained by the cost formula, the
  ANY-of prerequisite rule and a point budget tied to level, and it has to encode to a build code
  that round-trips byte-identically. A model asked for one will confidently return an illegal
  allocation and a plausible, useless code.
- Doc 10 built exactly the pieces that close that gap. Its evaluation endpoint returns every violation
  with the offending node named — a shape the retry loop can repair from rather than merely fail on.
- The output is the thing a player actually wants: a copy-pasteable build code, plus why.

## Technical Details:
- **Back-end** — a `talents` section on doc 24's response envelope: the proposed rank map, its cost
  and unspent points, the resulting stat vector, the build code, and the rationale.
- **Back-end** — the prompt's stable prefix carries the vocation's full tree — every node's `cost`,
  `max`, `kind`, `req` and per-rank effects — so the model chooses from real nodes rather than
  inventing them. The volatile suffix carries the snapshot's current allocation, level, the hunt's
  target context and the goal.
- **Back-end** — the model returns **node ids and ranks only**. It never returns a build code, a cost
  or a stat vector; those are computed from its rank map by doc 10, which is the only thing that makes
  them trustworthy.
- **Back-end** — validation is doc 10's evaluation path. A rejection is fed back with every violation
  named, per doc 24's retry loop; an unfixable proposal drops the section rather than shipping an
  illegal build.
- **Back-end** — the current allocation is in the prompt so the model can propose an *incremental*
  spend of unspent points, not only a full respec. Which of the two it produced must be explicit in
  the response.
- **Front-end** — a talents panel on doc 24's page: the proposed tree, the delta against the current
  allocation, the build code with a copy action, and the rationale.
- **Database** — none.
- **Dependencies** — none beyond docs 10 and 24.
- **Seeders** — none.

### Technical References:
- `docs/roadmap/10-talent-planner.md` — the deterministic core. Its evaluation endpoint returns one
  named violation per offending node specifically so this item's retry loop can repair from it.
- Cost model: smalls `cost × rank × (rank+1) / 2`, notables flat. Prerequisites are **ANY-of**, which
  makes deep nodes far cheaper to reach than the wiki claims — the prompt must state this rule, or
  the model will reason from the wrong one.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — node shape
  `{name, tier, col, kind, cost, max, req, per_rank}`; `absorb_all` / `dmg_all` mean all seven elements.
- Build code format `BT1-<VOC><LEVEL>-<PAYLOAD>`, nodes sorted alphabetically by internal id — emitted
  by doc 10, never by the model.
- Monk `Guiding Presence` (100 pts, `exp +5%, loot +5%`) may be party-wide and would then be the
  best-value node in the game per account. **Untested** — it must reach the model as uncertain.
- Sorcerer `Momentum`: an 18% proc that erases a 2s wait rather than shortening it, so its value is
  not linear in rank.
- One point per level; the paladin gained 8 levels in a single 123-minute capture, so a suggestion is
  stale within hours and must be cheap to re-run.
- `docs/knowledge-base/builds/rp-183-divine-hybrid-spear-shield.md` — a hand-built build to sanity-check output against.
- Non-negotiable #9 — the panel formats; it does not compute cost or legality.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.**
- Whether the model should be given the marginal ladder (doc 10) as prompt input, or reason from the
  tree alone. Handing it the ladder risks it parroting the ranking instead of judging.
- How to present a respec that is legal but wastes a large sunk investment.

## Blockers:
- The damage formula is undocumented (shared with docs 08 and 10), so any "this gains you X damage"
  claim in the rationale is modelled, not measured. It must be labelled as such rather than asserted.
