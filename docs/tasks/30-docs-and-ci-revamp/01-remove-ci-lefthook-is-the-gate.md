# 01 — Remove CI, make lefthook the stated gate

**Roadmap:** [30](../../roadmap/30-docs-and-ci-revamp.md) · **Scope:** repo · **Depends on:** —

## Context
- `.github/workflows/ci.yml` has never run. `gh run list` returns `[]`; `origin/main` is 177 commits
  behind and has no `.github/`, `packages/` or `docs/` at all. The application exists only on an
  unpushed local branch.
- Decision taken: **remove CI for now.** The agent workflow already runs `make check-fast` and
  lefthook covers the rest. Revisit once the repo is pushed and PRs exist.
- This task removes the fiction at its source. The five files that *describe* CI are corrected in
  task 04 — they only become true once the workflow is gone.

## Technical details
- **Repo** — delete `.github/` entirely, not just the workflow file. It is recoverable from git
  history; a dormant workflow file is the thing that made the docs lie in the first place.
- **Repo** — the workflow's two useful notes are **not** preserved here. They are restated in the
  README's testing section in task 03: `codegen-check` needs a dummy `DATABASE_URL`, and the
  integration tier needs no service container because Testcontainers boots its own Postgres.
  Capture them into the task 03 file before deleting, so they are not lost between commits.
- **Tooling** — rewrite `lefthook.yml:1-2`. It currently reads "The authoritative gate is
  `make check` in CI — this is the fast subset". It is the gate now. The install and bypass lines
  below it stay as they are.
- **Tooling** — no change to what lefthook *runs*. Pre-commit (oxlint fix, prettier, both
  typechecks) and pre-push (both unit suites) keep their current jobs; only the header comment is
  wrong.

## Acceptance criteria
- [x] `(manual)` `.github/` does not exist: `test ! -e .github` succeeds
- [x] `(manual)` no tracked file references a workflow path: `git grep -n "\.github/workflows"`
      returns nothing outside item 30's own docs, which describe the deletion as history
- [x] `(manual)` `lefthook.yml`'s header no longer contains the string `CI`, and names `make check`
      as the gate lefthook is the local subset of
- [x] `(manual)` `git show HEAD~1:.github/workflows/ci.yml` still resolves after the commit — the
      deletion is recoverable, not a rewrite
- [x] `(manual)` `pnpm install && git commit` on a trivial change still fires the pre-commit hook —
      deleting `.github/` did not disturb lefthook
- [x] `(manual)` `make check-fast` passes

## References
- `.github/workflows/ci.yml` — the workflow being deleted; two jobs, `static` and `test`.
- `lefthook.yml` — pre-commit (oxlint fix, prettier, both typechecks), pre-push (both unit suites).
- `Makefile` — `check-fast` and `check` targets, for the wording of what lefthook is a subset of.

## Implement with
Plain edits — no skill.
