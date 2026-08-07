# 02 — `rename()` and `deleteBySha256()` return `{ id }` and throw

**Roadmap:** [51](../../roadmap/51-capture-repository-return-shapes.md) · **Scope:** back-end · **Depends on:** —

## Context
- Both return `boolean`, which the repository standard does not allow
  (`docs/architecture-api.md:144`). The guard does not catch it — it checks only for surrogate-id
  params and a return matching `/ReadModel/`, so a `boolean` return is not checked at all.
- **The booleans are already dead.** `rename-capture.use-case.ts:34` and
  `delete-capture.use-case.ts:36` both `await` the call and discard the result, so changing them
  costs no caller a branch. The throw is the only observable change, and it is the honest one.
- **`rename()` stays a targeted update, not a load-and-`save()`.** Agreed 2026-08-07: it is the one
  acceptable case for mutating outside the aggregate, because no aggregate constraint bears on a
  label. Its own doc comment already makes the cost argument — the aggregate spans ~34k combat
  events, and reading and rewriting all of them to change one text column would be pure cost.
- Both stay keyed on the sha256 natural key, like `findBySha256` and unlike the route that leads
  there. No surrogate id crosses this boundary inward; resolving the route's id to a sha256 is a
  read, and reads are the DAO's.
- Independent of task 01 — different methods, different callers. Either can land first.

## Technical details
- **Back-end** — `rename()` and `deleteBySha256()` return `{ id }` on success and throw
  `NotFoundException` when nothing carries the sha256. Both callers discard the result today, so the
  throw is the only observable change.
- **Back-end** — `NotFoundException` from `@nestjs/common`, thrown from whichever layer notices.
  There is no custom error hierarchy and none is to be added (non-negotiable #5).
- **Back-end** — `deleteBySha256` stays one statement and a hard delete. Every child declares
  `onDelete: 'cascade'`, and `character_snapshot` rows are still left alone: a snapshot records a
  build, not a run, and other captures bracket against it.
- **Database** — none.

## Acceptance criteria
- [ ] `(integration)` `rename()` returns `{ id }` for the capture carrying that sha256
- [ ] `(integration)` `rename()` throws `NotFoundException` when no capture carries the sha256
- [ ] `(integration)` `deleteBySha256()` returns `{ id }` and removes the capture with its cascaded
      children
- [ ] `(integration)` `deleteBySha256()` throws `NotFoundException` when no capture carries the
      sha256
- [ ] `(integration)` deleting a capture leaves `character_snapshot` rows untouched
- [ ] `(unit)` neither use case branches on the result, and a `NotFoundException` reaches the caller

## References
- `docs/architecture-api.md:138` — the repository / DAO standard, and its closing rule that the fix
  for a failure is always moving the method, never adding an exemption.
- `packages/api/src/domain/repository/capture.repository.ts` — the two signatures.
- `packages/api/src/infrastructure/repository/capture.drizzle.repository.ts:123` — `rename`; `:148`
  `deleteBySha256`.
- `packages/api/src/application/write/rename-capture.use-case.ts:34` and
  `packages/api/src/application/write/delete-capture.use-case.ts:36` — the callers that discard the
  boolean today.
- CLAUDE.md non-negotiable 5 — no custom error hierarchy; throw the built-in `@nestjs/common`
  exceptions. Also #7 — repositories speak only domain objects.
- `docs/architecture-api.md`, `docs/gotchas.md`.

## Implement with
`/api-feature`
