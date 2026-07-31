# 03 — README: two installs, one enabled at a time

**Roadmap:** [36](../../roadmap/36-userscript-auto-update.md) · **Scope:** tooling · **Depends on:** 02

## Context
- Install today is six manual copy-paste steps (`README.md:55-68`) plus a note saying there is no
  auto-update. Once task 02 lands, that note is false and the steps are the wrong ones for the
  hunting machine.
- There are two audiences and they need different installs: the hunting machine wants to track
  `main` and never think about it again; the editing machine wants the body read from the working
  copy so a one-line change does not mean pasting into the dashboard.
- The two cannot be the same entry. `@require file://` needs *Allow access to file URLs* on the
  extension, and Chrome refuses it for scripts installed **from a URL** — so the local copy has to
  be a separate, hand-created script, not the auto-updating one with a `@require` added.
- Two enabled copies both match `https://baiakidle.com/*` and both run: two panels, two recorders,
  two posts per frame. One enabled at a time is a rule, not a suggestion.
- The alternatives are worth recording so nobody re-litigates them: TamperDAV is a WebDAV daemon to
  keep running for one file, and the Tampermonkey Editors extension moves editing to vscode.dev
  when the file is already open in the repo.

## Technical details
- **Docs** — rewrite step 2 as two installs, and say which is which: **track `main`** (install once
  from the raw URL, updates arrive on their own) for the hunting machine, and **local**
  (`@require file://` + *Allow access to file URLs*) for editing.
- **Docs** — state plainly that only one may be enabled: two copies of the same `@match` both run.
- **Docs** — the `@require` path is absolute and per-machine, so it is a README instruction, never a
  committed header line. Show the shape of the header stub the local entry holds.
- **Docs** — record why the other routes were not taken: TamperDAV, and the Tampermonkey Editors
  extension.
- **Docs** — replace the "already have an older copy" note: re-pasting is no longer the upgrade
  path for the tracking install. Keep the version history that explains what an old copy lacks, and
  add 2.3.0 (single toggle, narrower panel).
- **Docs** — say that auto-update tracks `main` with no review step, and that
  `node tools/socket-capture/selftest.mjs` in `check-fast` is what stands between a push and the
  browser.

## Acceptance criteria
- [ ] `(manual)` a clean Chrome profile following only the "track `main`" path ends with the panel
      on the game page and the recorder posting to the local API
- [ ] `(manual)` following the "local" path, an edit saved to the working copy is live after a page
      reload with nothing pasted into the dashboard
- [ ] `(manual)` the README states that only one of the two installs may be enabled, and why
- [ ] `(manual)` the README no longer claims the script has no `@updateURL`, and lists 2.3.0 in the
      version history

## References
- `tools/socket-capture/README.md:55-68` — the paste steps and the "already have an older copy" note
  this replaces.
- `tools/socket-capture/baiak-socket-capture.user.js:1-13` — the metadata block the local stub
  mirrors, minus the body.
- Roadmap 36 blocker: Chrome refuses *Allow access to file URLs* for scripts installed from a URL,
  which is why the two installs cannot be one.
- FAQ Q402 (Tampermonkey) — the source of the `@require file://` route and the alternatives.

## Implement with
Plain edit — no scaffolding skill applies.
