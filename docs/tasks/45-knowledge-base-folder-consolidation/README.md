# 45 — Consolidate the knowledge base under docs/

Sliced by referrer population, not by folder. Task 01 does every `git mv` and fixes the links inside
the moved files; tasks 02–04 each repoint one population of outside citations — `docs/` and the root
files, the two skills that write into the folders, and the code. That keeps the mechanical rewrite of
~68 files out of a single session, at the cost of a mid-branch window where outside citations still
name the old paths. Tasks 02, 03 and 04 are independent of each other.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-move-into-docs-knowledge-base.md) | Move the four into docs/knowledge-base/ | docs | — | 0/6 | not-started |
| [02](02-repoint-docs-and-root.md) | Repoint docs/, CLAUDE.md and README.md | docs | 01 | 0/6 | not-started |
| [03](03-repoint-the-writing-skills.md) | Repoint the two skills that write into the moved folders | docs | 01 | 0/6 | not-started |
| [04](04-repoint-code-and-drop-measurements-root.md) | Repoint code citations and delete MEASUREMENTS_ROOT | back-end | 01 | 0/7 | not-started |
