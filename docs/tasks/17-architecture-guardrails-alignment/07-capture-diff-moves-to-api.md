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

## Acceptance criteria
- [ ] `(unit)` the use case reproduces every case `capture-diff.util.test.ts` asserted, including
      the duration-mismatch threshold at 0.25 and both sides of it
- [ ] `(unit)` a character present in one capture only comes back `added` / `removed`, and its
      deltas are null rather than measured against zero
- [ ] `(unit)` per-hour rates are computed from each capture's own duration, so two captures of
      different length compare correctly
- [ ] `(integration)` the endpoint returns the diff for two seeded captures and 404s when either id
      is missing
- [ ] `(integration)` the presence enum serialises with its shared `enumName` in `openapi.json`
- [ ] `(manual)` `capture-diff.util.ts` and its test are deleted, and no rule-shaped calculation
      remains in `packages/web/src/features/capture/utils/`
- [ ] `(manual)` `make codegen` leaves the tree clean and `capture-diff.page.tsx` renders from the
      generated types with no local derivation
- [ ] `(manual)` `make check` is green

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
