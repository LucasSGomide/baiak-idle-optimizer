# 51 — Capture repository return shapes, and a guard that actually checks them

**Depends on:** — · **Status:** done · **Estimate:** 3

## Context
- **Three methods break the repository standard** (`docs/architecture-api.md:144`, "returns
  aggregates and value objects — never a surrogate id, never a `*ReadModel`"):
  `save(): SaveCaptureResultType` returns eight row counts, and `rename()` / `deleteBySha256()`
  return `boolean`.
- **`SaveCaptureResultType` is a read model wearing a different suffix.** `waveCount`,
  `combatEventCount`, `castCount`, `attackTickCount`, `yieldCount`, `levelupCount`, `memberCount`
  and `captureId` — a bespoke shape, which is the thing the DAO exists to absorb.
- **The guard passes vacuously.** `persistence-isolation.architecture.test.ts:100` checks only two
  things: params named like surrogate ids, and a return matching `/ReadModel/`. A `boolean` return
  is not checked at all, and `SaveCaptureResultType` escapes on its name. Fixing the code without
  widening the predicate leaves the door open for the next one.
- **The booleans are already dead.** `rename-capture.use-case.ts:34` and
  `delete-capture.use-case.ts:36` both `await` the call and discard the result, so changing them
  costs no caller a branch.
- **Now, because 52 adds methods to this same repository.** Landing an attribution write on a
  non-conforming shape bakes the violation deeper and doubles the later change.
- Not a behaviour change. No endpoint payload moves, no row moves, no measurement is affected.

## Technical Details:
- **Back-end** — `save()` returns the persisted `Capture`. The aggregate is what the caller asked to
  store, and it is the only shape the standard allows.
- **Back-end** — the eight counts move to the use case, which already holds the aggregate and the
  drop tallies. `SaveCaptureResultType` is deleted from `domain/repository/`, not relocated.
- **Back-end** — `rename()` and `deleteBySha256()` return `{ id }` on success and throw
  `NotFoundException` when nothing carries the sha256. Both callers discard the result today, so
  the throw is the only observable change and it is the honest one.
- **Back-end** — widen `repositoryViolations()`: a repository method must return `void`,
  `Promise<void>`, a domain class, an array of one, `{ id }`, or those unioned with `undefined`.
  Anything else fails by default, which is the opposite of today's allowlist-of-two.
- **Back-end** — the new predicate must be proved non-vacuous, as the existing suite already does at
  `persistence-isolation.architecture.test.ts:216`: a fixture returning `boolean` has to fail.
- **Back-end** — apply the same read to `character-snapshot.drizzle.repository.ts` and fix what the
  widened guard reports there.
- **Database** — none.

### Technical References:
- `docs/architecture-api.md:138` — the repository / DAO standard, and its closing rule that the fix
  for a failure is always moving the method, never adding an exemption.
- `packages/api/src/domain/repository/capture.repository.ts` — `SaveCaptureResultType` and the three
  signatures.
- `packages/api/src/infrastructure/repository/capture.drizzle.repository.ts:118,141,159` — the
  implementations.
- `packages/api/src/domain/persistence-isolation.architecture.test.ts:100` — `repositoryViolations`,
  the predicate to widen.
- `packages/api/src/entry-point/http/dto/recording-closed-response.dto.ts:23` and
  `packages/api/src/entry-point/http/mapper/recording.mapper.ts:47` — where the counts surface, and
  why they cannot simply be deleted.
- `packages/api/src/infrastructure/adapter/recording-window.memory.adapter.ts:113` — the second
  consumer of the counts.
- CLAUDE.md non-negotiable 7 — repositories speak only domain objects; bespoke shapes come from a
  read-only DAO.

## As built
- **Four methods, not three.** `reload()` returned `SaveCaptureResultType` too and the item did not
  name it. It had to move with `save()` or the widened guard would have failed on it.
- **The aggregate had no identity at all.** `Capture` carried no id and `capture.mapper.ts` rebuilt
  it without one, so "return the aggregate" would have silently dropped `captureId` — the handle
  `make capture-report id=` is run with. It gained an `assignId`, set by the repository on save and
  by the mapper on read, which refuses a second different id. That was the real work of task 01; the
  return type was the easy half.
- **The counts question resolved to "count the aggregate", against the item's own framing.** The
  blocker offered a value object of drop tallies or a separately reported difference. Neither
  survived the rule that a repository returns the aggregate: the drops are a *bug*, not a fact worth
  publishing — the parity suite asserts every combatlog entry is attributed — and the combat-event
  drop was **silent**, with no log at all, unlike the member drop beside it. Making it loud is what
  let the counts move without losing information.
- **`rename()` is the acknowledged exception to mutating through the aggregate**, and stays a
  targeted update. No aggregate constraint bears on a label, and the aggregate spans ~34k combat
  events a text column change should not rewrite.
- **The widened guard caught exactly one thing, and it was the predicted one.**
  `SaveSnapshotResultType` — whose `characterId` and `snapshotId` nothing read, only `deduplicated`.
  So `save()` returns the `CharacterSnapshot` and the dedupe outcome is carried on the aggregate.
- **Value objects needed their own type list.** `domainClassNames()` answers "did a DAO leak a domain
  type", where value objects are not the question; the return check needs them, since the standard's
  wording is "aggregates and value objects". Two lists, deliberately.
- **Mocks that returned invented tallies were hiding real numbers.** Once the capture repository mock
  handed back the aggregate, a load test asserting `castCount: 0` turned out to have a cast, a tick
  and a yield in its frames all along.

## Blockers:
- **The counts are persisted counts, not aggregate counts.** `insertCombatEvents` drops any event
  whose wave or character did not resolve (`capture.drizzle.repository.ts:266`), and `insertMembers`
  drops unresolved members (`:227`). Deriving the numbers from the aggregate in the use case would
  silently change what they mean. Either the repository returns the drop tallies as a value object,
  or the use case counts what it built and the difference is reported separately — decide before
  writing, because the HTTP response already publishes these numbers.
- **`captureId` is consumed as a handle.** `make capture-report id=<captureId>` is documented off the
  load output, so whatever replaces `SaveCaptureResultType` must still surface the new row's id.
