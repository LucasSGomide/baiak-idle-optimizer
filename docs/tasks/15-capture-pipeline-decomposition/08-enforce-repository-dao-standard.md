# 08 — Enforce the repository / DAO standard

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 06, 07

## Context
- Tasks 06 and 07 make both repositories aggregate-shaped. Without a guard the next slice adds a
  `saveX(parentId, rows)` and the split rots back.
- The rule is written down and made mechanical in the same commit that has no violations left to
  fix.

## Technical details
- **Back-end** — an architecture test asserts the standard: a `domain/repository/*.repository.ts`
  method takes and returns aggregates and value objects only — never a surrogate id, never a
  `*ReadModel`.
- **Back-end** — the mirror assertion for the read side: an `application/dao/*.dao.ts` method
  returns `*ReadModel` shapes only and never an aggregate, an entity or a domain repository type.
- **Back-end** — `domain/persistence-isolation.architecture.test.ts` is the existing home for
  layer rules oxlint cannot draw; extend it rather than starting a parallel file.
- **Back-end** — write the rule into `docs/architecture-api.md` beside the existing read/write
  split: the DAO is the read side and owes no aggregate; the repository is the write side and its
  whole API is the aggregate. Cite it from `CLAUDE.md`'s non-negotiables if the list is where the
  rule belongs.
- **Back-end** — the test names the standard in its failure message, the same way the oxlint
  `no-restricted-imports` overrides name their gotcha. The fix is always moving the method, never
  adding an exemption.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` the architecture test fails a repository method whose signature takes a surrogate id
- [x] `(unit)` the architecture test fails a repository method returning a `*ReadModel`
- [x] `(unit)` the architecture test fails a DAO method returning an aggregate or entity type
- [x] `(unit)` the test passes against `CaptureRepository`, `CharacterSnapshotRepository` and all
      four DAOs as tasks 06 and 07 leave them
- [x] `(unit)` each failure message names the standard and points at the offending file and method
- [x] `(manual)` `docs/architecture-api.md` states the repository / DAO rule beside the read/write
      split

## References
- `domain/persistence-isolation.architecture.test.ts` — the file to extend.
- `config/database/seeders/reference/mapper-isolation.architecture.test.ts` — the other existing
  architecture test, for shape.
- `packages/api/.oxlintrc.json` — how layer rules name their gotcha in the error message.
- [docs/architecture-api.md](../../architecture-api.md) — the read/write split this rule sharpens.
- [docs/gotchas.md](../../gotchas.md) #3 — the rule this one extends.

## Implement with
`/api-test`
