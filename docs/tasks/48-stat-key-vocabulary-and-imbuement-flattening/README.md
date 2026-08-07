# 48 — Reconcile the stat-key vocabulary and switch imbuement flattening on

Sliced by the decision each part carries: 01 names the keys (the `gameId → statKey` map, the item's
real deliverable), 02 prices them (protection aliases and unweighted keys, a different file and a
different call), 03 turns imbuements on. 02 and 03 both need 01's vocabulary but not each other, so
they can land in either order.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-game-id-stat-key-map.md) | Explicit `gameId → statKey` map | back-end | — | 0/6 | not-started |
| [02](02-protection-aliases-and-unweighted-keys.md) | Reconcile protections and surface unweighted keys | back-end | 01 | 0/5 | not-started |
| [03](03-imbuement-contributions.md) | Imbuement contributions under `StatSource.IMBUEMENT` | back-end | 01 | 0/7 | not-started |
