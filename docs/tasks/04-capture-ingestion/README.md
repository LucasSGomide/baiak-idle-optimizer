# 04 — Capture ingestion

Tasks for [roadmap 04](../../roadmap/04-capture-ingestion.md).

Task 01 is the spine: the CLI command, the streaming parser and the `capture` + `wave` tables.
Tasks 02, 03 and 04 are independent consumers of what it produces and can land in any order — 02
carries the ~34k-row `combatlog` volume, 03 the four small `fx` tables, 04 the snapshot links.
Task 06 is the read side of what they write, and task 05 is the screen over it.

Roadmap 03 is `done`, so task 04's `character_snapshot` / `game_snapshot` links have the persistence
they need, and `packages/web` is scaffolded against an approved `docs/architecture-web.md`.

Both of the roadmap doc's blockers are settled and written into the task files:

- **Capture file storage** — local disk, sha256 as identity, behind a `CaptureStorage` interface
  with a local-disk implementation injected by token. Moving to S3 later is a new class and a
  provider swap, with no call-site change.
- **Heterogeneous captures** — **flag, do not split.** A capture whose start and end snapshots
  disagree stays one row with `is_heterogeneous`, a reason and the change timestamp. Splitting was
  rejected because it fractures wave boundaries that straddle the event for no analytical gain.

A third blocker surfaced while implementing and was settled before task 03 started: **the capture
file never declares its party roster**, and the party order can change between runs, so `fx`'s
`memberId`/`slot` cannot be mapped from configuration. It is re-derived from every file by a vote
over co-timed `combatlog` vocations, corroborated by two weaker signals, and persisted in
`capture_member`. Task 03 carries the evidence and the counts.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-capture-load-cli.md) | `capture:load` CLI, streaming parser and wave segmentation | back-end | — | 8/8 | done |
| [02](02-combat-event-ingestion.md) | `combat_event` ingestion and actor resolution | back-end | 01 | 8/8 | done |
| [03](03-fx-derived-events.md) | `fx`-derived events: casts, attack ticks, yields, levelups | back-end | 01 | 12/12 | done |
| [04](04-snapshot-linking-and-heterogeneity.md) | Snapshot linking and heterogeneity flagging | back-end | 01 | 7/7 | done |
| [05](05-capture-list-screen.md) | Capture list screen | front-end | 06 | 5/5 | done |
| [06](06-capture-read-endpoint.md) | `GET /captures` read endpoint | back-end | 01, 04 | 7/7 | done |

Task 05's blockers are both resolved. The scaffolding one cleared on its own — `packages/web`
exists and its architecture doc is approved. The second, a missing capture read endpoint, is now
**task 06**: the task file forbids inventing a controller inside a front-end task, so the
`GET /captures` slice was split out rather than folded in. Every column it reads is already
populated by tasks 01–04, so it was plumbing. Both are now **done**: `GET /captures` is live, the
Orval client is generated, and the capture list screen renders against it at `/captures`.

Task 05's `(e2e)` criterion is met at the **integration** tier. `docs/architecture-web.md` reserves
Playwright for journeys against a real API and puts MSW-backed page rendering in the integration
tier, so `e2e/` stays unscaffolded rather than hosting a spec that drives fixtures.

Task 06 also settles a wrinkle task 05 had wrong: `capture.start_snapshot_id` is a single FK
pointing at whichever party member snapshotted most recently, so it is not party state. The list
row shows a **party level range** over the roster's start-bracket snapshots instead.
