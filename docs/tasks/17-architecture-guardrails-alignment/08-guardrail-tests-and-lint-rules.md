# 08 — Guardrail tests and oxlint rules

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** back-end · **Depends on:** 01, 02, 03, 04

## Context
- Tasks 01–04 make the tree match the standards. This one makes the standards enforced, so the
  drift cannot come back through a future PR.
- It lands last on purpose: these assertions fail against the tree as it is today.

## Technical details
- **Back-end** — extend `domain/persistence-isolation.architecture.test.ts` to assert the
  port/adapter pairing: every `*.port.ts` in `application/port/` has an implementing `*.adapter.ts`
  in `infrastructure/adapter/` sharing its base name, and no adapter exists without a port.
- **Back-end** — extend the same test with the lookup rule: no method on a `*.dao.ts` or
  `*.repository.ts` starts with `get`, and none declares a `| null` return. This is the rule task 04
  satisfied.
- **Back-end** — the retired suffixes are banned by `pnpm lint:suffix`, a `find` chained into
  `lint`. oxlint has no filename rule at all, so this is the `lint:env` / `lint:state` pattern from
  the web package — same gate, less elegance.
- **Back-end** — `application/port` needed **no new rule**: the existing per-layer overrides already
  cover it. `domain/` banning `**/application/**` rejects a port import with the dependency-rule
  message, and `application/` has no self-restriction, so a use case importing a port passes. Both
  directions were checked against real oxlint runs rather than assumed.
- **Back-end** — every rule's error message **names the doc or gotcha it comes from**, so a failure
  tells a contributor where the decision lives. The fix is always moving code, never an override.
- **Back-end** — each new assertion needs a proof that it fails: add the violating case, watch it
  fail, remove it. A guardrail nobody has seen fail is not known to work.
- **Database** — none.

## Acceptance criteria
- [x] `(unit)` the architecture test fails when a `*.port.ts` has no matching `*.adapter.ts`, and
      passes on the tree task 01 produced
- [x] `(unit)` the architecture test fails a DAO method named `getX` and a repository method
      declaring `| null` — also verified by putting a real `getThing(): … | null` into
      `capture.dao.ts` and watching the suite name both violations
- [x] `(unit)` the architecture test still makes its existing gotcha #3 assertion — domain objects
      free of Drizzle imports — unchanged (9 cases before, 18 after)
- [x] `(manual)` `pnpm lint:suffix` exits 0 on the tree and 1 with a `probe.client.ts` present,
      printing the offending path
- [x] `(manual)` oxlint passes for a use case importing `application/port` and fails for a
      `domain/` file importing it, with the dependency-rule message
- [x] `(manual)` `make check` is green on the real tree

## References
- `packages/api/src/domain/persistence-isolation.architecture.test.ts` — the existing assertions to
  extend, not replace.
- `docs/naming.md` — the closed suffix list and the retired-suffix table these rules encode.
- `docs/architecture-api.md` — the dependency-rule table per layer, and the repository/DAO standard.
- `packages/api/.oxlintrc.json` — the per-layer `no-restricted-imports` overrides; note task 03
  already rewrote the test-file opt-out glob.
- `CLAUDE.md` — "the dependency rule is enforced by oxlint, not by convention", and non-negotiable 8
  on the closed suffix list.

## Implement with
`/api-test`
