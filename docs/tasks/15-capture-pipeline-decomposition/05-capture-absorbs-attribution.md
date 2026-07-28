# 05 — Capture absorbs attribution, the use case orchestrates

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 02, 03, 04

## Context
- `execute` (72 lines) plus `parse` (103), `attribute` (78), `attributeFx` (110) and
  `resolveMembers` (57) are the whole 533-line file. With the reader, `Roster` and `segment()` in
  place, attribution is the last thing living outside the aggregate.
- The repository API is untouched here; it is still fed, now from the aggregate. Task 06 collapses
  it.

## Technical details
- **Back-end** — what remains of `LoadCaptureUseCase.execute` orchestrates named steps only; the
  private `parse`/`attribute`/`attributeFx`/`resolveMembers` methods go.
- **Back-end** — `Capture` holds its attributed combat events, its four `fx`-derived event kinds,
  its roster and its snapshot links, so nothing outside the aggregate carries wave indexes or
  character ids.
- **Back-end** — `snapshot-linking.service.ts` **stays** in `application/write`: it spans two
  aggregates and has no home in `domain/`. It is called from the use case, never from `Capture`, and
  it is a service call rather than a second use case (non-negotiable 2 / gotcha #4).
- **Back-end** — `CombatEvent` stays deliberately dumb; its "the game is the authority" comment is a
  decision, not an oversight. Do not add invariants to it.
- **Back-end** — both attribution failures stay counted, never thrown: an entry before the first
  `log` frame belongs to no wave, and a vocation with no character is reference data being behind.
  Summarise in one line each — never log inside a loop.
- **Back-end** — an unresolved member yields a null `characterId` on `fx` rows rather than dropping
  them: the cast still happened and still belongs to its wave, and the roster gap is already
  recorded in `capture_member`.
- **Back-end** — levelup levels still match their `log` frame within `CO_TIMED_WINDOW_MS`, not on
  equality; two members levelling in the same window stay unattributed.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` `Capture` attributes a combat entry to the wave live at its timestamp and to the
      character of its vocation, without the use case passing wave indexes
- [x] `(unit)` entries with no wave and vocations with no character are counted in `droppedEvents`
      and reported in one summary log line each, not one per row
- [x] `(unit)` a `fx` row whose member the roster did not resolve is kept with a null `characterId`
- [x] `(unit)` a levelup pairs with a `log` frame 1ms away, and two members levelling within the
      same window leave the level unattributed
- [x] `(unit)` `CombatEvent` gained no validation — construction still accepts what the game emits
- [x] `(unit)` `execute` calls named steps only; `parse`, `attribute`, `attributeFx` and
      `resolveMembers` no longer exist on the class
- [x] `(unit)` snapshot linking is still a `SnapshotLinkingService` call from the use case, and the
      use case imports no other use case (gotcha #4)
- [x] `(integration)` loading the reference capture produces the counts task 01 pinned

## References
- `application/write/load-capture.use-case.ts:96-533` — `execute` 72 lines, `parse` 103,
  `attribute` 78, `attributeFx` 110, `resolveMembers` 57.
- `docs/architecture-api.md` — "one use case per file, one public method" is satisfied literally and
  violated in spirit; this file is the counter-example to cite when the rule is next quoted.
- `application/write/snapshot-linking.service.ts` — stays where it is.
- `domain/entity/combat-event.entity.ts` — the "game is the authority" comment.
- [docs/gotchas.md](../../gotchas.md) #3 (domain never mirrors the DB schema) and #4 (a use case
  never imports another use case).

## Implement with
`/api-feature`
