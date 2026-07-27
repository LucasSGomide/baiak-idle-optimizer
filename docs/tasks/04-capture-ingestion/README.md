# 04 — Capture ingestion

Tasks for [roadmap 04](../../roadmap/04-capture-ingestion.md).

Task 01 is the spine: the CLI command, the streaming parser and the `capture` + `wave` tables.
Tasks 02, 03 and 04 are independent consumers of what it produces and can land in any order — 02
carries the ~34k-row `combatlog` volume, 03 the four small `fx` tables, 04 the snapshot links.
Task 05 has no sibling dependency at all; it can be built against MSW before a loader ever runs.

Roadmap 03 is still `in-progress`. Task 04 links `character_snapshot` and `game_snapshot` rows, so
it needs that item's persistence landed before its integration tests can pass.

Both of the roadmap doc's blockers are settled and written into the task files:

- **Capture file storage** — local disk, sha256 as identity, behind a `CaptureStorage` interface
  with a local-disk implementation injected by token. Moving to S3 later is a new class and a
  provider swap, with no call-site change.
- **Heterogeneous captures** — **flag, do not split.** A capture whose start and end snapshots
  disagree stays one row with `is_heterogeneous`, a reason and the change timestamp. Splitting was
  rejected because it fractures wave boundaries that straddle the event for no analytical gain.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-capture-load-cli.md) | `capture:load` CLI, streaming parser and wave segmentation | back-end | — | 0/8 | not-started |
| [02](02-combat-event-ingestion.md) | `combat_event` ingestion and actor resolution | back-end | 01 | 0/8 | not-started |
| [03](03-fx-derived-events.md) | `fx`-derived events: casts, attack ticks, yields, levelups | back-end | 01 | 0/8 | not-started |
| [04](04-snapshot-linking-and-heterogeneity.md) | Snapshot linking and heterogeneity flagging | back-end | 01 | 0/7 | not-started |
| [05](05-capture-list-screen.md) | Capture list screen | front-end | — | 0/5 | blocked |

Task 05 is **blocked before scaffolding**, same as roadmap 03's task 06: `packages/web` does not
exist yet and `docs/architecture-web.md` is still a proposal pending approval. Approving the web
architecture doc unblocks both.
