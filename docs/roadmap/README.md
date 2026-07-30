# Roadmap

Committed work. One doc per item, numbered on creation — **the number is a permanent ID, never
renumbered**. Ordering lives in this table only.

**Rules**

- Table is regenerated from the docs' metadata header (`Depends on` / `Status` / `Estimate`) on
  every add. Edit the doc, not the table.
- Sort: **Ready** (every dependency `done`) first, then **Blocked**, each by estimate desc,
  ties by number asc. **Parked** last.
- `Depends on` is roadmap numbers only. `—` means nothing blocks it.
- Status: `not-started` · `in-progress` · `parked` · `done`. Blocked is derived, never stored.
- Add items with `/roadmap-plan-item`.

**Next up:** [10](10-talent-planner.md) talent planner, broken down in
[../tasks/10-talent-planner/](../tasks/10-talent-planner/). Its first four tasks are the
deterministic core — cost model, ANY-of prerequisites, build code parity, stat vector — which an
AI build suggester will consume later, so they land before the tree screen.

Then [24](24-ai-build-suggestion-foundation.md), the AI build suggester's foundation — 25–29 each add
one section on top of it, in the order talents → resistances → rotation → gear → imbuements.
[22](22-seed-spells.md) and [23](23-seed-imbuements.md) are independent of all of it and unblock
07 and 09 as well as their own AI sections.

Still queued: [20](20-capture-refresh-button.md) capture refresh button, which needs re-planning
first — it was written against `CAPTURE_SOURCE_ROOT` and a folder of unloaded `.ndjson` files, and 19
deleted both. The table sorts by estimate; the sort is not a priority, these lines are.

**Items 22–29 were written from a design conversation, not a grilling.** Each carries an
`## Open questions:` section, and every one of them says the same thing: run `/roadmap-plan-item`
before `/roadmap-task-breakdown`.

## Ready

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [15](15-capture-pipeline-decomposition.md) | Capture pipeline decomposition | 11 | — | done |
| [01](01-database-foundation.md) | Database foundation | 10 | — | done |
| [04](04-capture-ingestion.md) | Capture ingestion | 10 | 01, 02, 03 | done |
| [02](02-reference-data-ingest.md) | Reference data ingest | 9 | 01 | done |
| [03](03-character-snapshots.md) | Character snapshots and stat flattening | 9 | 01, 02 | done |
| [05](05-combat-analytics.md) | Combat analytics | 9 | 03, 04 | done |
| [24](24-ai-build-suggestion-foundation.md) | AI build suggestion: foundation | 9 | 03, 05, 06, 16 | not-started |
| [08](08-gear-planner.md) | Gear planner | 8 | 02, 03, 06 | not-started |
| [10](10-talent-planner.md) | Talent planner | 8 | 02, 03, 06 | in-progress |
| [16](16-front-end-foundation.md) | Front-end foundation: UI primitives and feature folders | 8 | — | done |
| [19](19-recorder-control.md) | Recorder control from the game page | 8 | 04 | done |
| [06](06-target-context.md) | Target context contract | 7 | 02 | done |
| [11](11-hunt-selector.md) | Hunt selector | 7 | 02, 03, 06 | not-started |
| [17](17-architecture-guardrails-alignment.md) | Architecture guardrails alignment | 7 | — | done |
| [12](12-boss-run-support.md) | Boss run support | 6 | 04 | not-started |
| [14](14-attribute-effectiveness.md) | Attribute effectiveness and build tier list | 6 | 03, 04, 05 | not-started |
| [22](22-seed-spells.md) | Seed spells | 5 | — | not-started |
| [23](23-seed-imbuements.md) | Seed imbuements | 5 | — | not-started |
| [20](20-capture-refresh-button.md) | Capture refresh button | 3 | 04, 16 | not-started |
| [21](21-hunt-name-on-every-capture.md) | Hunt name on every capture | 3 | 19 | done |
| [30](30-docs-and-ci-revamp.md) | Documentation and CI revamp | 3 | — | not-started |
| [18](18-character-sync-button.md) | Character sync button | 2 | 03, 16 | done |

## Blocked

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [07](07-rotation-analysis.md) | Rotation analysis | 8 | 02, 04, 06, 22 | not-started |
| [09](09-imbuement-planner.md) | Imbuement planner | 7 | 02, 03, 06, 08, 23 | not-started |
| [25](25-ai-build-suggestion-talents.md) | AI build suggestion: talents | 6 | 10, 24 | not-started |
| [27](27-ai-build-suggestion-rotation.md) | AI build suggestion: spell rotation | 6 | 07, 24 | not-started |
| [28](28-ai-build-suggestion-gear.md) | AI build suggestion: gear | 6 | 08, 24 | not-started |
| [29](29-ai-build-suggestion-imbuements.md) | AI build suggestion: imbuements | 6 | 09, 24 | not-started |
| [26](26-ai-build-suggestion-resistances.md) | AI build suggestion: resistances | 5 | 24 | not-started |

## Parked

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [13](13-pvp-arena.md) | PVP / arena support | 3 | 04, 06 | parked |
