# 53 — Snapshot links decay because `captured_at` moves

**Depends on:** — · **Status:** not-started · **Estimate:** 3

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
- **Database** — `captured_at` becomes **frozen**: when this build was first seen. A new nullable
  `last_seen_at` absorbs the refresh, so "how current is this row" is still answerable.
- **Database** — one migration, generated and committed, applied in place with `make db-migrate`.
  Existing rows backfill `last_seen_at = captured_at`; neither column is dropped.
- **Back-end** — `refreshVolatile` sets `volatile` and `last_seen_at`, and stops touching
  `captured_at`. That single line is the whole behavioural fix.
- **Back-end** — `latestSnapshot` orders by `captured_at desc` to decide what the previous build
  was. With `captured_at` frozen this still resolves the newest *build*, which is what the dedupe
  compares — but it must be checked, not assumed, since the ordering column now means something
  else.
- **Back-end** — `listSnapshotBrackets` and `tightestStart`/`tightestEnd` keep using `captured_at`.
  Frozen, it finally means what they already assume it means.
- **Back-end** — no attempt to repair links written before this lands. The original timestamps are
  gone; there is nothing to recompute them from. Report which captures look impossible instead.
- **Back-end** — a capture whose linked snapshot's `captured_at` falls **inside or after** its own
  window is provably wrong. That check is cheap and is the only honest way to size the damage.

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

## Blockers:
- **The blast radius is unmeasured.** Captures 86 and 87 are proven wrong; every other capture is
  unaudited. The inside-or-after check above is what sizes it, and it has to run before anyone
  decides whether historical links are worth caring about.
- **Some already-wrong links may be unfixable but still load-bearing.** `stat-weights.md`
  §*Data index* cites capture ids per experiment, and `run-pair-comparability.vo.ts:139` treats a
  null start snapshot as a refusal — so blanking a bad link is not free, it turns a silently wrong
  pair into a loudly refused one. Which is better is a decision, not a default.
