# 36 — Userscript auto-update and a local edit loop

Breakdown of [roadmap 36](../../roadmap/36-userscript-auto-update.md).

Scope is the userscript and the gate around it — nothing in `packages/api` or `packages/web`, so no
architecture doc applies. Verify every task with `node tools/socket-capture/selftest.mjs`.

01 and 02 are independent and can land in either order. 03 documents what 02 wires, so it comes
last.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-panel-layout-revamp.md) | Panel layout revamp and a single record/stop toggle | tooling | — | 9/9 | done |
| [02](02-auto-update-and-version-guard.md) | Auto-update tags, the version-bump guard, and the self-test in the gate | tooling | — | 7/7 | done |
| [03](03-two-installs-readme.md) | README: two installs, one enabled at a time | tooling | 02 | 2/4 | in-progress |

03's two open criteria are the browser-side installs — a clean Chrome profile on the raw URL, and an
edit to the working copy going live through `@require file://`. Neither is checkable from here.
