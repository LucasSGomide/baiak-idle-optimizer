# 07 — CharacterSnapshot flattening and a save-only repository

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 01

## Context
- `stat-flattening.service.ts` (177 lines) computes a snapshot's own stat vector from outside the
  aggregate, which is why the repository needs a second `replaceStats` call keyed by `snapshotId`.
- The character side of the standard, independent of the capture pipeline — nothing here waits on
  tasks 02–06.

## Technical details
- **Back-end** — `stat-flattening.service.ts` (177 lines) becomes `CharacterSnapshot` behaviour;
  drop its `@Injectable()` registration from `config/modules/character.module.ts`.
- **Back-end** — `CharacterSnapshotRepository.replaceStats(snapshotId, stats)` folds into
  `save(snapshot)` once flattening is `CharacterSnapshot` behaviour. Replacing the stat vector stays
  wholesale, in the same transaction as the snapshot — re-flattening never duplicates.
- **Back-end** — the reference values flattening multiplies against (talent effects, rarity
  attribute per-level values, item base stats) come from `StatReferenceDao`. The use case reads
  them and hands them to the aggregate; the aggregate never reaches for a DAO.
- **Back-end** — DAOs stay read-only and keep returning `*ReadModel`s — a DAO never returns an
  aggregate, which is the entire point of the split.
- **Back-end** — build-hash dedupe stays in the repository, not in the use case: an unchanged build
  refreshes volatile fields and imbuement `ms_remaining` instead of inserting a row.
- **Back-end** — encapsulation is the payoff, not getters: the snapshot exposes its stat vector, not
  the intermediate multiplications.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` `CharacterSnapshot` flattens talents (per-rank and once-only effects), rarity
      attributes and item base stats into the same vector `StatFlatteningService` produced
- [x] `(unit)` each flattened stat carries its `StatSource`
- [x] `(unit)` the aggregate takes reference values as an argument and imports no DAO
- [x] `(unit)` `CharacterSnapshotRepository` exposes `save` only; `replaceStats` is gone and no
      method takes a `snapshotId`
- [x] `(integration)` `save` persists the snapshot, its children and its stat vector in one
      transaction
- [x] `(integration)` re-saving an unchanged build inserts no row, refreshes volatile fields and
      imbuement `ms_remaining`, and leaves exactly one stat vector
- [x] `(unit)` `StatFlatteningService` is gone from `config/modules/character.module.ts` and
      `domain/` imports no Drizzle schema (gotcha #3)

## References
- `application/write/stat-flattening.service.ts` — the 177 lines being absorbed.
- `domain/repository/character-snapshot.repository.ts` — `save`, `replaceStats`, and the dedupe
  contract to preserve.
- `application/dao/stat-reference.dao.ts` — the read models flattening consumes.
- `config/modules/character.module.ts` — the registration being dropped.
- [docs/gotchas.md](../../gotchas.md) #3 — domain objects never import Drizzle schemas.
- Anemic-vs-rich guidance —
  https://milanjovanovic.tech/blog/refactoring-from-an-anemic-domain-model-to-a-rich-domain-model

## Implement with
`/api-feature`
