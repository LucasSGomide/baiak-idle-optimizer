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
- ~~**Dependencies** — blocked before scaffolding~~ — **cleared**: `packages/web` is scaffolded and
  `docs/architecture-web.md` is approved, with `src/features/character/` as the precedent to follow.
- **Back-end** — the list endpoint is not in this roadmap item's Technical Details. If no endpoint
  exists when this is picked up, surface it as a gap rather than inventing a controller here.
  **This is where the task now stands.** Tasks 01–04 shipped the whole write path, but the API
  exposes only `/characters` — there is no capture read endpoint, so there is nothing for Orval to
  generate a client from and no way to honour "no hand-written fetch". Per the instruction above,
  the controller was **not** invented here. See the gap below.

## Gap blocking this task
A `GET /captures` read slice is missing and belongs to the back-end, not to this front-end task:

- `application/dao/capture.dao.ts` — a `CaptureDao` returning hunt name, `started_at` / `ended_at`,
  the heterogeneity flag with its reason and timestamp, and the start snapshot's level/build.
- `application/read/list-captures.use-case.ts` — a query use case over that DAO (read path: no
  aggregate loading, `docs/architecture-api.md`).
- `infrastructure/dao/capture.drizzle.dao.ts` — the Drizzle implementation.
- `entry-point/http/controller/capture.controller.ts` + a response DTO, with `enumName`
  `'HeterogeneityReason'` on the reason field (gotcha #2), then `make codegen`.

Every column the screen needs already exists and is populated — this is plumbing, not design. It is
roughly the size of roadmap 03's task 05 (`snapshot-read-endpoint`), which is the model to copy.

## Acceptance criteria
- [x] `(manual)` if `packages/web` does not exist or `docs/architecture-web.md` is still a
      proposal, the task is reported blocked and nothing is scaffolded — *cleared: both exist. The
      task is now blocked one step later, on the missing read endpoint above.*
- [ ] `(unit)` the list row renders hunt, duration derived from `started_at` / `ended_at`, and the
      start snapshot's character state
- [ ] `(unit)` a capture with `is_heterogeneous = true` renders the warning with its reason and
      change timestamp; a homogeneous one renders none
- [ ] `(unit)` an empty capture list renders an empty state, not a spinner
- [ ] `(e2e)` the capture list loads against MSW fixtures and shows one row per capture, flagged
      rows included

## References
- `docs/architecture-web.md` — approved; `packages/web` is scaffolded against it.
- `docs/naming.md` — file naming in `packages/web`.
- `packages/web/src/features/character/` — the sibling front-end feature, shipped; follow its
  page / component / mock / type file split.
- `packages/api/src/entry-point/http/controller/character.controller.ts` — the read slice to copy
  when the `GET /captures` gap above is closed.

## Implement with
`/web-feature`
