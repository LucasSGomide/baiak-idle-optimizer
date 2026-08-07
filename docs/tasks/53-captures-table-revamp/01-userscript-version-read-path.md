# 01 — `userscriptVersion` on the captures list read path

**Roadmap:** [53](../../roadmap/53-captures-table-revamp.md) · **Scope:** back-end · **Depends on:** —

## Context
- `userscriptVersion` has been recorded since userscript 2.7 and is already persisted and read back
  by the repository mapper (`capture.mapper.ts:228`), but no screen shows it — the one fact that
  says which recorder generation a capture came from is invisible.
- The captures table gains a Version column in task 04; the column needs the field on the list
  payload first, and this slice ships that end of it on its own.
- Nothing in the domain, the loader or the migrations changes — the column exists, only the read
  path is blind to it.

## Technical details
- **Back-end** — add `userscriptVersion` to the `listCaptures` select
  (`capture.drizzle.dao.ts:38`), to `CaptureListItemReadModel`, and to `CaptureResponseDto` as a
  nullable string; then `make codegen`. Nothing in the domain, the loader or the migrations changes.
- **Back-end** — gotcha #7: `nullable: true` alone makes Nest emit `"type": "object"`, which Orval
  turns into an index-signature object and every web-side use of it fails the typecheck. The
  property must be `@ApiProperty({ type: String, nullable: true })`.
- **Back-end** — the field is nullable: every capture loaded before userscript 2.7 has no
  `recorder-config` frame (`baiak-socket-capture.user.js:405`), so `null` is the normal case for
  existing rows, not an error state.
- **Back-end** — the DAO is read-only and speaks its own read model, never a domain object
  (non-negotiable 7).
- **Back-end** — `packages/api/openapi.json` and `packages/web/src/api/generated` are both
  committed; `make codegen-check` fails the gate if they are stale.

## Acceptance criteria
- [x] `(integration)` `listCaptures` returns `userscriptVersion` for a capture persisted with one
- [x] `(integration)` `listCaptures` returns `null` for `userscriptVersion` on a capture persisted
      without a `recorder-config` frame
- [x] `(unit)` `CaptureResponseDto` exposes `userscriptVersion` as an optional/nullable string
- [x] `(unit)` the `userscriptVersion` `@ApiProperty` passes `type: String` beside `nullable: true`,
      so the emitted schema is a nullable string and not `"type": "object"` (gotcha #7)
- [x] `(unit)` the generated web client types `userscriptVersion` as `string | null`, not as an
      index-signature object
- [x] `(manual)` `make codegen` leaves `openapi.json` and the generated web client committed and
      `make codegen-check` passes

## References
- `packages/api/src/infrastructure/dao/capture.drizzle.dao.ts:36` — the list query gaining the column.
- `packages/api/src/infrastructure/repository/capture.mapper.ts:228` — proof the column is already
  persisted and read back.
- `tools/socket-capture/baiak-socket-capture.user.js:411` — where the version enters a capture, and
  why captures older than 2.7 have none.
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).
- [docs/gotchas.md](../../gotchas.md) — **#7**, a nullable `@ApiProperty` must state its `type`,
  including its second trap: Orval appends to `model/index.ts` and never prunes it. Non-negotiable 7
  (DAOs are read-only).

## Implement with
`/api-feature`
