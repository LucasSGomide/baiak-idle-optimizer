# 51 — Capture repository return shapes, and a guard that actually checks them

Sliced by which methods move: 01 takes the two that return row counts (`save` and `reload` — the
roadmap named only the first), 02 takes the two that return `boolean`. 03 widens the guard last,
because the deny-by-default predicate fails on the very methods 01 and 02 repair.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-save-and-reload-return-the-capture.md) | `save()` and `reload()` return the Capture | back-end | — | 0/9 | not-started |
| [02](02-rename-and-delete-return-id-and-throw.md) | `rename()` and `deleteBySha256()` return `{ id }` and throw | back-end | — | 0/6 | not-started |
| [03](03-widen-the-repository-guard.md) | Widen `repositoryViolations()` to an allowlist of shapes | back-end | 01, 02 | 0/6 | not-started |
