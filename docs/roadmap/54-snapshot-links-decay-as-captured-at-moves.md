# 54 — Snapshot links decay because `captured_at` moves

**Depends on:** — · **Status:** done · **Estimate:** 3

## Context
- `character_snapshot.captured_at` is **mutable**. When a snapshot is taken and the build hash is
  unchanged, the dedupe path updates the existing row's `captured_at` to the new time
  (`character-snapshot.drizzle.repository.ts:147`). That is the dedupe working as designed.
- `capture.start_snapshot_id` is resolved **once, at load time**, by comparing that timestamp
  against the capture's window (`load-capture.use-case.ts:237`, "the latest `before` across the
  party"). The id is then frozen. The timestamp it was chosen for is not.
- So a correct link silently becomes a nonsensical one. Captures 86 and 87 (solo knight, 2026-08-08)
  both link snapshot 78 — Finório's, whose build never moved all session. It was the right "before"
  when 86 loaded at 05:16; a later snapshot round dragged its `captured_at` to 05:31:48, after both
  runs had ended.
- **This is not the known reload problem.** That one is a protocol matter — the game only writes
  state back on reconnect, so a snapshot taken without a hard reload describes a stale build. This
  is a storage matter and would corrupt links even if the reload problem vanished. See
  `explorations/09`.
- It already breaks a real read. `run-pair-comparability.vo.ts:152` refuses a pair when both sides
  link the same start snapshot, reporting "no respec between them". 86 and 87 both link 78, so
  `compare-run-pair` refuses the pair — despite the weapon genuinely changing between them.
- Provenance is the half of this database that cannot be regenerated (CLAUDE.md). A link that
  decays without anyone touching it is the worst shape that can take: nothing looks wrong.

## Technical Details:
- **Database** — `captured_at` becomes **frozen**: when this build was first seen. A new
  `last_seen_at` absorbs the refresh, so "how current is this row" is still answerable. It is
  **NOT NULL**: the migration backfills every existing row and `refreshVolatile` always sets it, so
  a nullable column would only buy a `?? capturedAt` fallback that can never fire.
- **Database** — one migration, generated and committed, applied in place with `make db-migrate`.
  Existing rows backfill `last_seen_at = captured_at`; neither column is dropped.
- **Back-end** — `refreshVolatile` sets `volatile` and `last_seen_at`, and stops touching
  `captured_at`. That single line is the whole behavioural fix.
- **Back-end** — `latestSnapshot` orders by `captured_at desc` to decide what the previous build
  was. With `captured_at` frozen this still resolves the newest *build*, which is what the dedupe
  compares — but it must be checked, not assumed, since the ordering column now means something
  else.
- **Back-end** — `listSnapshotBrackets` and `tightestStart` keep using `captured_at`. Frozen, it
  finally means what they already assume it means. (`tightestEnd` could not — see *As built*.)
- **Back-end** — no attempt to repair links written before this lands. The original timestamps are
  gone; there is nothing to recompute them from. Report which captures look impossible instead.
- **Back-end** — a capture whose linked snapshot's `captured_at` falls **inside or after** its own
  window is provably wrong. That check is cheap and is the only honest way to size the damage.
- **Front-end** — the characters panel shows one timestamp today and would silently start meaning
  "first seen". It shows both, on two labelled lines, so no freshness signal is lost.
- **Front-end** — while both timestamps are being wired up, the app's two duplicate date formatters
  collapse into one shared formatter rendering **local** time as `DD/MM/YYYY-HH:MM`, applied to
  every date reference in the front-end. The API keeps serving UTC. Accepted trade-off:
  `stat-weights.md` records capture times in UTC, so cross-referencing a screen against the
  knowledge base now needs a mental offset.

### Technical References:
- `packages/api/src/infrastructure/repository/character-snapshot.drizzle.repository.ts:147` —
  `refreshVolatile`, the line that moves `captured_at`.
- `packages/api/src/infrastructure/repository/character-snapshot.drizzle.repository.ts:131` —
  `latestSnapshot`, which orders on the same column.
- `packages/api/src/application/write/load-capture.use-case.ts:171` — `link()`, where the ids are
  chosen and frozen.
- `packages/api/src/application/write/load-capture.use-case.ts:237` — `tightestStart`, "the latest
  `before` across the party" — note it is across the party, so a solo run can link another
  character's row.
- `packages/api/src/domain/value-object/run-pair-comparability.vo.ts:152` — the equal-start-snapshot
  refusal this defect triggers.
- `packages/api/src/config/database/schemas/character.schema.ts` — the table the column lives on.
- `docs/knowledge-base/known-limitations.md` — the caveat this item retires.
- CLAUDE.md, *The local database holds irreplaceable data* — take a `make db-dump` first.

## Findings
- **The blast radius is measured — it is nearly total.** 77 of the 79 captures carrying a start
  link point at a snapshot whose `captured_at` falls after the capture *ended*, and the 79 captures
  share only 29 distinct start snapshots.
- The pattern is uniform, and it is the recording protocol's own shape: run, then snapshot. The
  snapshot dedupes, drags the existing row to ~1s past the run it was meant to precede, and every
  earlier capture pointing at that row now points into its own future.

  ```
  capture 87  ran 05:26:48 → 05:31:47   start snapshot 78, captured_at 05:31:48
  capture 86  ran 05:16:56 → 05:21:55   start snapshot 78, captured_at 05:31:48
  capture 83  ran 23:58:47 → 00:06:15   start snapshot 76, captured_at 00:28:43
  ```

  ```sql
  select c.id, c.started_at, c.ended_at, c.start_snapshot_id, s.captured_at
  from capture c join character_snapshot s on s.id = c.start_snapshot_id
  where s.captured_at >= c.started_at order by c.id desc;
  ```
- **An impossible timestamp is not the same as a wrong build.** Capture 87 → snapshot 78 is
  arguably still the right row: Finório's build never moved, only the timestamp did. The proven
  harm is narrower — `run-pair-comparability.vo.ts:152` refuses a pair on equal start snapshots, and
  with 79 captures collapsed onto 29 snapshots that refusal fires far more often than it should.
- Because the number was obtained in one query, the audit endpoint this item originally proposed
  was **dropped**. Re-deriving a known number behind a use case and a route is make-work.

## As built
- **The "keep using `captured_at`" bullet above was wrong about the end side, and the tests caught
  it.** Freezing the column silently nulled `capture.end_snapshot_id` for every capture whose build
  did not change: `tightestEnd` looks for a snapshot *first seen* after the window, and an unchanged
  build has none — only one *last seen* after it. 71 of the 79 existing captures are that shape, so
  shipping the bullet as written would have dropped roughly nine end links in ten. The "after"
  bracket and `tightestEnd` both moved to `last_seen_at`; the "before" side kept `captured_at`. Each
  side of a bracket asks about a different end of the span a snapshot row covers, which was never
  expressible while one column tried to mean both.
- **`latestSnapshot` was safe to leave on `captured_at`, and the reason is worth keeping.** A row can
  only be refreshed while it is already the latest, so first-seen order and last-seen order can
  never disagree about which build is newest. That is pinned by a test rather than left to the
  reader.
- **The backfill could not be tested in the container tier.** It migrates an empty database, so
  there are no pre-existing rows to backfill — the only rows that qualify live in the local
  database. Verified there instead, either side of `make db-migrate`: 81/81 rows backfilled, and the
  md5 over every capture's `(start_snapshot_id, end_snapshot_id)` pair unchanged.
- **`nearestSnapshot`'s "before" side kept its `created_at` fallback**, which is now redundant for
  new rows but is the only thing that still brackets the 77 pre-freeze rows whose `captured_at` was
  already dragged past their own window. Removing it would break `capture:reload` on historical
  captures.
- The web suite had no pinned timezone. It does now (`TZ=America/Sao_Paulo` in `vite.config.ts`) —
  without it a UTC machine passes every local-time assertion for the wrong reason.

## Blockers:
- **Some already-wrong links may be unfixable but still load-bearing.** `stat-weights.md`
  §*Data index* cites capture ids per experiment, and `run-pair-comparability.vo.ts:139` treats a
  null start snapshot as a refusal — so blanking a bad link is not free, it turns a silently wrong
  pair into a loudly refused one. Which is better is a decision, not a default.
