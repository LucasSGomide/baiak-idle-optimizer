# 03 — Widen `repositoryViolations()` to an allowlist of shapes

**Roadmap:** [51](../../roadmap/51-capture-repository-return-shapes.md) · **Scope:** back-end · **Depends on:** 01, 02

## Context
- **The guard passes vacuously.** `persistence-isolation.architecture.test.ts:100` checks two things
  only: params named like surrogate ids, and a return matching `/ReadModel/`. A `boolean` return is
  not checked at all, and `SaveCaptureResultType` escaped on its name.
- Fixing the code without widening the predicate leaves the door open for the next one. This is the
  slice that makes tasks 01 and 02 stay fixed.
- Goes last on purpose: the widened predicate fails on the very methods 01 and 02 repair, so running
  it earlier would leave the repo red.
- The predicate must be **deny-by-default**. Today it is an allowlist of two offences; anything
  unrecognised passes. Inverting that is the point of the slice.
- Widening it will report violations on repositories nobody has looked at with this lens, which is
  the second half of the work rather than a surprise.

## Technical details
- **Back-end** — widen `repositoryViolations()`: a repository method must return `void`,
  `Promise<void>`, a domain class, an array of one, `{ id }`, or those unioned with `undefined`.
  Anything else fails by default, which is the opposite of today's allowlist-of-two.
- **Back-end** — the new predicate must be proved non-vacuous, as the existing suite already does at
  `persistence-isolation.architecture.test.ts:216`: a fixture returning `boolean` has to fail.
- **Back-end** — apply the same read to `character-snapshot.drizzle.repository.ts` and fix what the
  widened guard reports there.
- **Back-end** — the surrogate-id param check stays exactly as it is. Only the return-shape half is
  being replaced.
- **Back-end** — only the **interfaces** are checked, unchanged from today: they are the contract,
  and the implementations that satisfy them follow.
- **Database** — none.

## Acceptance criteria
- [ ] `(unit)` a fixture interface returning `boolean` is reported as a violation
- [ ] `(unit)` a fixture returning an unrecognised bespoke type is reported — the predicate denies by
      default rather than allowing what it does not recognise
- [ ] `(unit)` `void`, `Promise<void>`, a domain class, an array of one, `{ id }` and each unioned
      with `undefined` are all accepted
- [ ] `(unit)` the existing surrogate-id param check still reports `captureId: number`
- [ ] `(unit)` every repository interface in the tree passes the widened predicate, including
      `character-snapshot.repository.ts`
- [ ] `(unit)` the non-vacuity test still finds the method signatures it is checking, so the suite
      cannot pass on an empty list

## References
- `docs/architecture-api.md:138` — the repository / DAO standard, and its closing rule that the fix
  for a failure is always moving the method, never adding an exemption.
- `packages/api/src/domain/persistence-isolation.architecture.test.ts:100` — `repositoryViolations`,
  the predicate to widen; `:216` the existing non-vacuity proof to follow.
- `packages/api/src/domain/repository/character-snapshot.repository.ts` — the second repository to
  read with the widened lens.
- CLAUDE.md non-negotiable 7 — repositories speak only domain objects and `save()` is an upsert;
  bespoke shapes come from a DAO, which is read-only. Also non-negotiable 8: the file-suffix list is
  closed, so a fixture lives inside an existing suffix rather than earning a new one.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
