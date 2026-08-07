# 53 — Captures table: paging, filters and a row action menu

Sliced so the back-end half ships alone, each shared primitive arrives with its first consumer
rather than speculatively, and the destructive half — the ⋯ menu, the delete dialog and the
propagation-stopping that keeps a clickable row from firing on them — is its own commit with its
own integration coverage.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-userscript-version-read-path.md) | `userscriptVersion` on the captures list read path | back-end | — | 0/6 | not-started |
| [02](02-data-table-pagination.md) | Data-table pagination and URL page state on `/captures` | front-end | — | 0/8 | not-started |
| [03](03-capture-filters.md) | Capture search and kind filter | front-end | 02 | 0/6 | not-started |
| [04](04-column-trim-and-clickable-row.md) | Column trim, Version cell and a clickable row | front-end | 01, 02 | 0/8 | not-started |
| [05](05-row-action-menu.md) | Alert-dialog primitive and the ⋯ row action menu | front-end | 04 | 0/9 | not-started |
