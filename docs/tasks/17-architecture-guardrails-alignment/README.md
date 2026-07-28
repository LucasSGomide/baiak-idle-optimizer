# 17 — Architecture guardrails alignment

Tasks for [roadmap 17](../../roadmap/17-architecture-guardrails-alignment.md).

Mostly independent. 01–04 are renames and audits that make the tree match the standards; they can
land in any order. 08 goes last because it asserts what 01–04 produce, and its tests fail against
the tree as it stands. 03 is separate from 02 because it rewrites the layer-lint opt-out glob, which
breaks lint repo-wide if it is wrong. 05 is the only slice with runtime risk, and 07 the only one
that changes behaviour.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-ports-and-adapters.md) | Ports and adapters rename | back-end | — | 0/6 | not-started |
| [02](02-retired-suffixes.md) | Retired suffixes: reader, loader, fixture, service | back-end | — | 0/6 | not-started |
| [03](03-integration-test-setup.md) | One integration-test setup and the lint opt-out glob | back-end | — | 0/6 | not-started |
| [04](04-find-and-nullable-audit.md) | find* and nullable audit | back-end | — | 0/6 | not-started |
| [05](05-transaction-interceptor.md) | Per-request transaction interceptor | back-end | 03 | 0/8 | not-started |
| [06](06-generated-msw-handlers.md) | Generated MSW handlers and one render setup | front-end | — | 0/7 | not-started |
| [07](07-capture-diff-moves-to-api.md) | Capture diff moves to the API | full-stack | 06 | 0/8 | not-started |
| [08](08-guardrail-tests-and-lint-rules.md) | Guardrail tests and oxlint rules | back-end | 01, 02, 03, 04 | 0/6 | not-started |
