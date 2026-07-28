# 03 — Roster domain class and MemberResolution value object

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 01

## Context
- `member-resolution.util.ts` (241 lines) holds the party's central invariant — one character per
  vocation — where `domain/` cannot see it, so nothing enforces it.
- Slot resolution is the input to every later attribution step, so it moves before the aggregate
  absorbs attribution in task 05.

## Technical details
- **Back-end** — `member-resolution.util.ts` (241 lines) becomes a `Roster` domain class owning slot
  resolution, enforcing one character per vocation.
- **Back-end** — `CO_TIMED_WINDOW_MS = 50` moves with the voting and must reproduce the measured
  counts exactly (1894/0 and 2056/0 clean votes), or the tuning is silently lost.
- **Back-end** — `member-resolution.util.ts:8` `MemberResolution` is a twin of a Postgres enum
  (gotcha #3). Moving it into `domain/` makes it a `value-object/*.enum.ts` with an explicit
  `enumName` shared across every usage (gotcha #2, non-negotiable 3).
- **Back-end** — check whether `MemberResolution` is already exposed through the OpenAPI surface
  before renaming anything; a rename that changes the generated web client is a codegen break, not a
  refactor.
- **Back-end** — the three roster signals (cast vote, heal target, levelup) resolve to a vocation or
  a character name. `Roster` owns the voting and the disagreement report; mapping a resolved
  vocation or name onto a `characterId` stays in the application layer, which is the only layer that
  knows the party.
- **Back-end** — encapsulation is the payoff, not getters: `Roster` exposes resolved members and
  disagreements, not its vote tallies.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` `Roster` resolves a member from a cast vote, from a heal target and from a levelup
      signal, reporting which signal resolved it
- [x] `(unit)` two signals claiming the same slot differently produce a disagreement, and the
      strongest claim is kept
- [x] `(unit)` a roster that would place two characters of the same vocation is rejected
- [x] `(unit)` signals co-timed within 50ms are matched and signals outside the window are not
- [x] `(unit)` resolving the reference capture reproduces the tuned counts (1894/0 and 2056/0)
      exactly — verified by probe against the gitignored capture and pinned by the window's
      boundary; see [task 01's note](01-characterisation-tests.md#note--the-two-reference-capture-numbers)
- [x] `(unit)` `MemberResolution` lives in `domain/value-object` with an explicit `enumName`
      (gotcha #2) and the `domain/` layer imports no Drizzle schema (gotcha #3)
- [x] `(integration)` `make codegen` reports no drift after the move — the OpenAPI surface is
      unchanged

## References
- `application/write/member-resolution.util.ts` — the 241 lines being moved; `:8` the enum twin,
  `:19` the tuned window.
- `memory: party-unique-vocations` — one character per vocation per party is why attribution by
  `voc` alone works. That is the invariant `Roster` carries.
- [docs/gotchas.md](../../gotchas.md) #2 (`enumName`) and #3 (domain never mirrors the DB schema).
- Anemic-vs-rich guidance: encapsulation is the payoff, not getters —
  https://milanjovanovic.tech/blog/refactoring-from-an-anemic-domain-model-to-a-rich-domain-model
- `domain/persistence-isolation.architecture.test.ts` — already enforces the domain import rule.

## Implement with
`/api-feature`
