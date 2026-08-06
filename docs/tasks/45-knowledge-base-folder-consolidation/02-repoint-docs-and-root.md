# 02 — Repoint docs/, CLAUDE.md and README.md

**Roadmap:** [45](../../roadmap/45-knowledge-base-folder-consolidation.md) · **Scope:** docs · **Depends on:** 01

## Context
- The largest population of citations to the moved folders lives under `docs/` — roadmap items,
  explorations and `docs/damage-formula-data-collection.md` — plus the two root files that describe
  the repo's own shape.
- Task 01 moved the files; these references still name the old paths. Until they are rewritten the
  roadmap docs cite folders that do not exist, which is exactly the breakage this item exists to
  avoid leaving behind.
- Independent of tasks 03 and 04; any order.

## Technical details
- **Docs** — 164 `wiki/` references across 68 files and 31 `builds/` references across 20. Many are
  bare citations (`wiki/04`, `wiki/08`) rather than markdown links, so a blind find-and-replace on
  `wiki/` will corrupt prose. Rewrite by resolving each, not by regex.
- **Docs** — `CLAUDE.md`'s "Two things live in this repo" list and `README.md`'s knowledge-base link
  both name the old paths.
- **Docs** — heaviest referrers under `docs/`: `roadmap/42`, `roadmap/40`, `roadmap/23`,
  `roadmap/02`, `roadmap/22`, `explorations/07`, `explorations/06`, `explorations/02`,
  `roadmap/{03,07,08,09,10,11,13,14,18,25,26,28,29,30,31,32,33,41,44}`, and
  `docs/damage-formula-data-collection.md`.
- **Docs** — a roadmap doc for a **done** item is a historical record. Repoint its links so they
  resolve, but do not reword its prose or restate what shipped.
- **Docs** — `docs/explorations/06-retire-the-markdown-folders.md` must keep naming the same files
  it names today; only their paths change. It is the deletion item, and losing a path from its
  Technical References loses a code tie.
- **Docs** — `docs/roadmap/45-knowledge-base-folder-consolidation.md` is itself a referrer. Leave its
  Technical Details describing the *old* paths — it is the record of the move, not a live citation.
- **Docs** — references to `measurements/2026-07-25-glooth-baseline.md` (`roadmap/31:9,46`) point at
  a file that no longer exists. Drop the link, keep the prose.

## Acceptance criteria
- [ ] `(manual)` `git grep -nE '(^|[^-/])(wiki|builds)/' -- docs CLAUDE.md README.md` returns only
      lines inside `docs/knowledge-base/` and the roadmap-45 doc
- [ ] `(manual)` `git grep -n 'party\.md' -- docs CLAUDE.md README.md` returns no reference to a
      root-level `party.md`
- [ ] `(manual)` `git grep -n 'measurements/' -- docs CLAUDE.md README.md` returns only the
      roadmap-45 and exploration-06 docs, which describe the old layout on purpose
- [ ] `(manual)` every markdown link changed by this task resolves — check each with `test -e`
- [ ] `(manual)` `CLAUDE.md`'s "Two things live in this repo" list names `docs/knowledge-base/`, and
      `README.md`'s knowledge-base link points at `docs/knowledge-base/README.md`
- [ ] `(manual)` `make check-fast` passes, including `roadmap-check`

## References
- `docs/explorations/06-retire-the-markdown-folders.md` — the deletion item this must not pre-empt;
  its Technical References list every code tie to `builds/` and `measurements/`.
- `docs/roadmap/30-docs-and-ci-revamp.md` — documented this clutter but did not move it.
- `CLAUDE.md`, `README.md` — the two root files naming the old paths.

## Implement with
Plain edits — no skill.
