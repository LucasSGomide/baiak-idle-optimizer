# 03 — One integration-test setup and the lint opt-out glob

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** back-end · **Depends on:** —

## Context
- `.harness.ts` is retired. Test bootstrap now lives in a small fixed set of named files so a second
  one cannot be added by accident.
- The layer-lint opt-out is keyed on the `.harness.ts` glob. Retiring the suffix without rewriting
  the glob makes every test file start failing the layer rules.

## Technical details
- **Back-end** — three files collapse into one `config/database/integration-test.setup.ts`:
  `integration-test.harness.ts`, `integration-env.harness.ts`, and `database-error.harness.ts`.
  The last exports `rejectedDatabaseError` and `PG_ERROR` — assertion helpers, not fakes, and the
  same kind of thing as `firstRow`, which already lived in the setup file. Folded in, not made a
  `.mock.ts`.
- **Back-end** — the setup file ends up both imported by test files *and* registered as the
  integration project's `setupFilesAfterEnv`. Its module body runs once per test file either way,
  so `jest.setTimeout` and the shutdown `afterAll` register exactly once.
- **Back-end** — three config files key on the retired suffix, not one: `.oxlintrc.json:128`,
  `tsconfig.build.json` (the build exclusion) and `jest.config.ts` (coverage exclusion **and** the
  `setupFilesAfterEnv` path). All four references move in this commit.
- **Back-end** — `IntegrationTestHarness` → `IntegrationTestSetup`. `firstRow(...)` keeps its name
  and moves with it; `/api-test` already tells contributors to import it from the shared setup.
- **Back-end** — `integration-test.harness.integration.test.ts` renames to match its subject.
- **Back-end** — **`packages/api/.oxlintrc.json:128` lists `**/*.harness.ts` in the opt-out glob
  that lets test files reach across layers.** Replace it with the fixed setup filenames in the same
  commit. Getting this wrong fails lint repo-wide, which is why this task is separate from 02.
- **Back-end** — all integration tests still share one container per Jest worker. This is a rename
  and a merge, not a change to container lifecycle; if the merge changes when the container boots,
  that is a regression.
- **Back-end** — every integration test imports from the old harness paths and updates here.
- **Database** — none.

## Acceptance criteria
- [x] `(integration)` the existing harness integration test passes against
      `integration-test.setup.ts`, proving migrations run and the container is reused
- [x] `(integration)` the shared container is one instance per worker — asserted through
      `getInstance()` returning the same instance, which is the mechanism that makes files share it
- [x] `(integration)` `firstRow(...)` still fails with its real message when a query returns nothing
      *(nothing asserted this before; two cases added)*
- [x] `(manual)` no file under `packages/api` matches `*.harness.ts`, and the only bootstrap file is
      `config/database/integration-test.setup.ts`
- [x] `(manual)` `make api-lint` passes with the rewritten opt-out glob, and a test file still
      reaching across layers is still allowed to
- [x] `(manual)` `make check` is green end to end, including the full integration tier

## References
- `docs/naming.md` — "Test bootstrap has no suffix", and the fixed list of setup filenames.
- `packages/api/.oxlintrc.json:128` — the `.harness.ts` opt-out glob this task rewrites.
- `ARCHITECTURE-HANDOVER.md` §2 and open question 4 — the collapse, and the lint-glob trap.
- `.claude/skills/api-test/SKILL.md` — the integration conventions and `firstRow`; its
  `references/` files still say "harness" and are superseded by this task.

## Implement with
`/api-test`
