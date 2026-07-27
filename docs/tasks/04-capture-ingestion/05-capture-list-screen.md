# 05 — Capture list screen

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** front-end · **Depends on:** 06

## Context
- The only read surface this roadmap item owns: which captures exist, what they cover, and which
  ones are unsafe to compare. Has no sibling dependency — it can be built against MSW handlers
  before any loader runs.

## Technical details
- **Front-end** — capture list with hunt, duration, character state and a heterogeneity warning.
- **Front-end** — a flagged capture renders the warning inline with its reason (`levelup` /
  `imbuement_expiry` / `build_change`) and the timestamp it changed at, so the user knows why the
  numbers may not compare.
- **Front-end** — duration comes from `started_at` / `ended_at`; character state is the party's
  **level range** (`partyLevelRange.min`–`max`), rendered as one label per row.
  - Corrected from "the linked start snapshot's build". `capture.start_snapshot_id` is a single FK
    and the linking service picks whichever party member snapshotted most recently, so that field
    names an arbitrary character rather than party state. Task 06 serves the range instead; see its
    Technical Details for the reasoning. A capture with no bracketing snapshot gets a null range and
    renders no level label — not a zero, not a spinner.
- **Front-end** — Tanstack Query against the generated Orval client, MSW handlers for the fixture
  responses; no hand-written fetch.
- ~~**Dependencies** — blocked before scaffolding~~ — **cleared**: `packages/web` is scaffolded and
  `docs/architecture-web.md` is approved, with `src/features/character/` as the precedent to follow.
- **Back-end** — the list endpoint is not in this roadmap item's Technical Details. If no endpoint
  exists when this is picked up, surface it as a gap rather than inventing a controller here.
  Tasks 01–04 shipped the whole write path but the API exposed only `/characters`, so the gap was
  surfaced rather than filled here. It is now **task [06](06-capture-read-endpoint.md)**, which this
  task depends on; the controller is still not invented in this file.

## Acceptance criteria
- [x] `(manual)` if `packages/web` does not exist or `docs/architecture-web.md` is still a
      proposal, the task is reported blocked and nothing is scaffolded — *cleared: both exist. The
      task is now blocked one step later, on the missing read endpoint above.*
- [x] `(unit)` the list row renders hunt, duration derived from `started_at` / `ended_at`, and the
      party level range; a capture with a null range renders no level label
- [x] `(unit)` a capture with `is_heterogeneous = true` renders the warning with its reason and
      change timestamp; a homogeneous one renders none
- [x] `(unit)` an empty capture list renders an empty state, not a spinner — *covered at the
      integration tier: emptiness is a page state and the page owns the query, so the row component
      never sees it.*
- [x] `(e2e)` the capture list loads against MSW fixtures and shows one row per capture, flagged
      rows included — *covered by `captures.page.integration.test.tsx`, not Playwright.
      `docs/architecture-web.md` puts MSW-backed page rendering in the integration tier and reserves
      E2E for journeys against a **real** API; a Playwright spec driving MSW would contradict it.
      `e2e/` stays unscaffolded until a journey needs a real browser and a real server.*

## References
- `docs/architecture-web.md` — approved; `packages/web` is scaffolded against it.
- `docs/naming.md` — file naming in `packages/web`.
- `packages/web/src/features/character/` — the sibling front-end feature, shipped; follow its
  page / component / mock / type file split.
- [06](06-capture-read-endpoint.md) — the `GET /captures` slice this screen consumes, including the
  shape of `partyLevelRange` and the `HeterogeneityReason` enum.

## Implement with
`/web-feature`
