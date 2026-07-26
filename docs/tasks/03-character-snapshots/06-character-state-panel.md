# 06 — Read-only character state panel

**Roadmap:** [03](../../roadmap/03-character-snapshots.md) · **Scope:** front-end · **Depends on:** 05

## Context
- Every planning decision needs to see current character state without opening the game. This
  slice renders what task 05 serves — read-only, shown inline where a decision needs it, starting
  with a standalone characters page.

## Technical details
- **Front-end** — read-only character state panel: name, vocation, level, `captured_at`, skills,
  talent ranks, equipment with tier/attrs/imbuements, and the stat vector grouped by `source`.
- **Front-end** — built as a reusable component so later features (gear planner, talent planner)
  can embed it inline; this slice mounts it on a characters route.
- **Front-end** — data via the generated Orval client and Tanstack Query against
  `GET /characters`; MSW handlers for tests.
- **Front-end** — imbuement `ms_remaining` renders as remaining hunt time; an empty imbuement list
  renders as "none applied" — capacity is unknown to this endpoint, never claim "no slots".
- **Front-end** — no mutations anywhere in the panel — the API is read-only and so is the UI.

## Acceptance criteria
- [ ] `(e2e)` the characters page shows each character's name, vocation, level and latest
      snapshot's equipment against MSW-mocked data
- [ ] `(e2e)` the stat vector renders grouped by source, so a total is explainable in the UI
- [ ] `(e2e)` a character with a null snapshot shows an empty state instead of crashing
- [ ] `(unit)` an equipment piece with no imbuements renders "none applied", not "no slots"
- [ ] `(unit)` the panel component renders from props alone, so other pages can embed it

## References
- `docs/architecture-web.md` — **proposal, pending approval**; if still unapproved, flag before
  scaffolding.
- `docs/naming.md`.
- Task 05's response shape.

## Implement with
`/web-feature`
