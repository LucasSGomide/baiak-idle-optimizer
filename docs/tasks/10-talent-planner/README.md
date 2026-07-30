# 10 — Talent planner

Breakdown of [roadmap 10](../../roadmap/10-talent-planner.md).

Tasks 01–04 are the deterministic core: cost model, ANY-of prerequisites, build code parity, stat
vector, and the endpoints that expose them. They are the foundation the AI build suggester consumes
later, which is why allocation evaluation is a first-class endpoint here rather than logic private
to the tree screen — an externally-proposed allocation has to come back *legal or not, and why*, in
a form the caller can repair from.

Tasks 05–07 are the planner in its own right: the marginal ladder, the respec projection, and the
screen.

Task 02 is the acceptance gate for the whole domain. The Python is not retired until a real exported
code round-trips byte-identically.

Two open blockers carried from the roadmap doc: the damage formula is undocumented (shared with doc
08), which tasks 05 and 06 answer by naming affected terms in `unverifiedFields` rather than
returning a fabricated number; and `packages/web/e2e` is not scaffolded, which task 07 is the first
work to need.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-talent-tree-domain.md) | Talent tree domain: cost model and prerequisites | back-end | — | 0/10 | not-started |
| [02](02-buildcode-parity.md) | Build code encoder and parity gate | back-end | 01 | 0/6 | not-started |
| [03](03-allocation-stat-vector.md) | Allocation stat vector | back-end | 01 | 0/7 | not-started |
| [04](04-tree-and-evaluation-endpoints.md) | Tree catalog and allocation evaluation endpoints | back-end | 01, 02, 03 | 0/8 | not-started |
| [05](05-marginal-ladder.md) | Marginal ladder against a target context | back-end | 03, 04 | 0/7 | not-started |
| [06](06-respec-projection.md) | Respec projection | back-end | 05 | 0/6 | not-started |
| [07](07-tree-planner-screen.md) | Tree planner screen | front-end | 04, 05 | 0/7 | not-started |
