# 30 — Documentation and CI revamp

Sliced so no commit documents a state that is not yet true: 01 deletes CI, which is what makes 04's
corrections accurate; 02 empties the knowledge-base half out of the README so 03 is a rewrite of
what remains rather than a delete-and-rewrite in one diff. 01 and 02 are independent of each other.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-remove-ci-lefthook-is-the-gate.md) | Remove CI, make lefthook the stated gate | repo | — | 0/6 | not-started |
| [02](02-extract-knowledge-base-doc.md) | Extract the knowledge base into docs/knowledge-base.md | docs | — | 0/5 | not-started |
| [03](03-rewrite-root-readme.md) | Rewrite the root README application-first | docs | 01, 02 | 0/8 | not-started |
| [04](04-correct-the-ci-claims.md) | Correct the CI claims in the remaining files | docs | 01 | 0/5 | not-started |
