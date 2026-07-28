# 07 — Capture diff moves to the API

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** full-stack · **Depends on:** 06

## Context
- `capture-diff.util.ts` is 203 lines of rule-shaped calculation in `packages/web`: presence
  classification, per-hour normalisation, a duration-mismatch threshold, null-vs-zero rules.
- The same rules are wanted by the CLI and the reports, and a rule in two places drifts.
- The only slice in item 17 that changes behaviour and needs a contract change.

## Technical details
- **Back-end** — the diff becomes a read: a DAO method plus an `application/read` use case behind a
  new endpoint over two capture ids. It composes and shapes, so it is **not** the pass-through case
  where a controller may call a DAO directly.
- **Back-end** — the rules move verbatim, not reinterpreted. `DURATION_MISMATCH_THRESHOLD` (0.25),
  `MS_PER_HOUR`, the `'both' | 'added' | 'removed'` presence classification, and the "delta is null
  when either side is unknown — never measured against a zero that isn't there" rule are each a
  decision already made and already tested.
- **Back-end** — the response DTO is built by a `.mapper.ts` in `entry-point/http/mapper/`. Every
  enum crossing the boundary — presence in particular — needs an explicit shared `enumName`.
- **Back-end** — `capture-diff.util.test.ts` is the specification for this move. Port its cases to
  the use case's unit tests before deleting it; a case that no longer has an owner is a rule being
  dropped.
- **Front-end** — delete `capture-diff.util.ts` and its test. `capture-diff.page.tsx` fetches the
  new endpoint and renders what it is given.
- **Front-end** — the three `*-format.util.ts` files and `class-name.util.ts` are formatting and
  **stay**. This task is not a sweep of `utils/`.
- **Front-end** — `make codegen` runs here: the client and the generated MSW handlers both change.
- **Database** — none. The diff is computed per request from data already stored; nothing is
  persisted unless a measurement says otherwise, and that would be a separate decision.

## As built

- **The report shaping had to be extracted first.** The diff needs the same ratios the report
  screen shows, and a use case may not import another (gotcha #4), so `toCaptureReport` moved out
  of `GetCaptureReportUseCase` into `application/read/capture-report.util.ts`. Both reads call it;
  neither owns it.
- `GET /captures/diff?before=&after=` is declared **before** `:id/report` in the controller, or
  `diff` gets read as a capture id.
- Presence became a real enum, `application/read/character-presence.enum.ts`, with
  `ApiCharacterPresenceProperty` carrying `enumName: 'CharacterPresence'` — it survives codegen as
  a named union rather than three inline strings.
- The response DTO is built by `entry-point/http/mapper/capture-diff.mapper.ts`, the first mapper
  in that folder. **The two older capture DTOs still use a static `from()`**, which
  architecture-api.md now disallows; that drift is pre-existing, was not in this task's scope, and
  is worth its own item.
- Two rules the move made explicit, both previously implicit in the screen: diffing a capture
  against itself is a 400, and a 404 names *which* id was missing.
- The eight page tests now serve a diff payload instead of two reports. They assert formatting,
  expansion and warnings — the arithmetic is pinned in `packages/api` and asserted once.

## Acceptance criteria
- [x] `(unit)` every case the web `capture-diff.util.test.ts` asserted is reproduced, including the
      0.25 threshold and both sides of it *(pinned on `diffCaptureReports`, where the rules now
      live, rather than through the use case — the use case has its own five cases)*
- [x] `(unit)` a character present in one capture only comes back `added` / `removed`, and its
      deltas are null rather than measured against zero — both directions
- [x] `(unit)` per-hour rates are computed from each capture's own duration, so two captures of
      different length compare correctly
- [x] `(integration)` the endpoint returns the diff for two seeded captures, 404s naming whichever
      id is missing, and 400s on a capture diffed against itself
- [x] `(integration)` the presence enum serialises with its shared `enumName` in `openapi.json` and
      lands in the client as a named `CharacterPresence`
- [x] `(manual)` `capture-diff.util.ts` and its test are deleted; only the three `*-format.util.ts`
      files remain in `packages/web`, which are formatting and stay
- [x] `(manual)` `make codegen` leaves the tree clean and `capture-diff.page.tsx` renders from the
      generated types with no local derivation
- [x] `(manual)` `make check` is green

## References
- `packages/web/src/features/capture/utils/capture-diff.util.ts` — the rules to move; its doc
  comment states the intent (`report.py --diff`) and the thresholds.
- `packages/web/src/features/capture/utils/capture-diff.util.test.ts` — the specification to port.
- `docs/architecture-web.md` — the dumb-front-end rule and the honest exception; this is the case it
  was written for.
- `docs/architecture-api.md` — the read path, and why a composing read gets a use case rather than a
  direct DAO call from the controller.
- `docs/gotchas.md` #2 — `enumName` shared across every usage of an exposed enum.
- `CLAUDE.md` non-negotiable 9 — rule-shaped calculation belongs to the API.

## Implement with
`/api-feature`, then `/web-feature`
