# 04 — Correct the CI claims in the remaining files

**Roadmap:** [30](../../roadmap/30-docs-and-ci-revamp.md) · **Scope:** docs · **Depends on:** 01

## Context
- Live files assert that CI enforces the gate. It does not, and after task 01 there is no workflow
  at all. Every one of these lines has to say what is actually true: lefthook plus `make check`
  run by hand or by the agent workflow.
- Depends on 01 — these lines only become correct once `.github/` is gone.
- Two of the seven sites were not in the roadmap doc and were found by grep; they are included
  here rather than left to rot.

## Technical details
- **Docs** — `CLAUDE.md:47`: "Both are committed and CI fails if they are stale" → the drift check
  is `make codegen-check`, part of `make check`.
- **Docs** — `CLAUDE.md:53`: "`make check` is the gate. GitHub Actions runs it on every push and
  PR; a lefthook pre-commit hook runs the fast subset locally" → drop the GitHub Actions clause;
  lefthook is the only automated gate.
- **Docs** — `docs/architecture-api.md:87`: "CI runs the same target" → remove.
- **Docs** — `docs/architecture-web.md:101`: "CI re-runs both and fails on…" → `make codegen-check`
  does.
- **Docs** — `docs/architecture-web.md:162`: "All three gates are in CI" → all three are in
  `make check`.
- **Docs** — `.claude/skills/api-feature/SKILL.md:73`: "CI runs the same targets, and the pre-commit
  hook runs a subset" → keep the pre-commit half, drop the CI half.
- **Docs** — `Makefile:113`: `codegen-check` help text "(what CI runs)" → describe what it checks,
  not who runs it.
- **Docs** — `Makefile:164`: `check` help text "the full gate — what CI runs" → "the full gate".
- **Docs** — leave every `docs/roadmap/*` and `docs/explorations/*` mention alone (05, 18, 24, 34,
  36, explorations/06). They are the historical record of a decision or describe unbuilt work, and
  are rewritten when that work is built.
- **Docs** — do not touch `README.md`; task 03 owns it. Its one "there is no CI pipeline" is
  deliberate.
- **Code/config** — grep found **eight more live sites** the roadmap doc did not count, all of them
  asserting CI as a running mechanism rather than as history. Same fix, same commit:
  `.claude/skills/roadmap-sync/SKILL.md:19`, `.prettierignore:6`, `docker-compose.yml:2`,
  `packages/api/src/entry-point/cli/emit-openapi.cli.ts:21`, `packages/web/vite.config.ts:18`, and
  the two `report-parity` test headers. Where "CI" was shorthand for "the automated gate", the
  reasoning survives — reword to `make check` / "the gate", do not delete the rationale.

## Acceptance criteria
- [x] `(manual)` `git grep -ni "github actions"` returns nothing outside item 30's own docs, which
      quote the old wording to say what was corrected
- [x] `(manual)` `git grep -nE "\bCI\b"` returns no line that asserts CI *runs* anything. What may
      remain: `docs/roadmap/*` and `docs/explorations/*` (history and unbuilt work), the generated
      rows naming item 30's own title, and `README.md`'s "there is no CI pipeline"
- [x] `(manual)` `make help` output contains no mention of CI
- [x] `(manual)` every edited line names a target that exists in the `Makefile`
- [x] `(manual)` `make check-fast` passes — it covers the two edited test files and the two edited
      source/config files

## References
- `CLAUDE.md:47`, `:53` — the gate section and the codegen claim.
- `docs/architecture-api.md:87`, `docs/architecture-web.md:101`, `:162` — the per-package gate
  claims.
- `.claude/skills/api-feature/SKILL.md:73` — the skill's own gate instruction.
- `Makefile:113`, `:164` — help text for `codegen-check` and `check`.

## Implement with
Plain edits — no skill.
