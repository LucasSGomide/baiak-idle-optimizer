# 05 — Capture list screen

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** front-end · **Depends on:** —

## Context
- The only read surface this roadmap item owns: which captures exist, what they cover, and which
  ones are unsafe to compare. Has no sibling dependency — it can be built against MSW handlers
  before any loader runs.

## Technical details
- **Front-end** — capture list with hunt, duration, character state and a heterogeneity warning.
- **Front-end** — a flagged capture renders the warning inline with its reason (`levelup` /
  `imbuement_expiry` / `build_change`) and the timestamp it changed at, so the user knows why the
  numbers may not compare.
- **Front-end** — duration comes from `started_at` / `ended_at`; character state is the linked
  start snapshot's build.
- **Front-end** — Tanstack Query against the generated Orval client, MSW handlers for the fixture
  responses; no hand-written fetch.
- **Dependencies** — this is **blocked before scaffolding**: `packages/web` does not exist and
  `docs/architecture-web.md` is still a proposal pending approval. Flag that and stop rather than
  scaffolding the web package off an unapproved standard.
- **Back-end** — the list endpoint is not in this roadmap item's Technical Details. If no endpoint
  exists when this is picked up, surface it as a gap rather than inventing a controller here.

## Acceptance criteria
- [ ] `(manual)` if `packages/web` does not exist or `docs/architecture-web.md` is still a
      proposal, the task is reported blocked and nothing is scaffolded
- [ ] `(unit)` the list row renders hunt, duration derived from `started_at` / `ended_at`, and the
      start snapshot's character state
- [ ] `(unit)` a capture with `is_heterogeneous = true` renders the warning with its reason and
      change timestamp; a homogeneous one renders none
- [ ] `(unit)` an empty capture list renders an empty state, not a spinner
- [ ] `(e2e)` the capture list loads against MSW fixtures and shows one row per capture, flagged
      rows included

## References
- `docs/architecture-web.md` — **proposal, pending approval**; read before scaffolding anything.
- `docs/naming.md` — file naming in `packages/web`.
- `packages/web/src/features/character/` — the sibling front-end feature, shipped; follow its
  page / component / mock / type file split
  blocked on the same approval; follow whatever precedent it sets.

## Implement with
`/web-feature`
