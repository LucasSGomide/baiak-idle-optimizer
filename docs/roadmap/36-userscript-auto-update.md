# 36 — Userscript auto-update and a local edit loop

**Depends on:** 19 · **Status:** done · **Estimate:** 3

> Broken down into three tasks on 2026-07-31 and shipped the same day; the folder is retired and
> what it learned is in `## As built`. Both browser-side installs were verified by hand before it
> closed.

## Context
- The recorder is installed by copy-paste. `tools/socket-capture/README.md:55-68` is six manual
  steps, and Tampermonkey keeps whatever was last pasted forever — the script carries no
  `@updateURL`, so nothing ever tells the operator they are behind.
- It bites in practice. `feat(socket-capture): name a run from the recorder panel` (410ccff)
  shipped the name field and left `@version` at 2.1.2; the bump came later in e1f7bf6, after a
  session was spent recording runs against a stale copy. A stale script fails *silently* — the
  panel simply lacks the control, and the capture lands unnamed.
- The repo is **public** (`github.com/LucasSGomide/baiak-idle-optimizer`), so
  `@updateURL`/`@downloadURL` can point at the raw file on `main` with no token and no release
  step. That is the whole fix for the consumer side.
- Editing is the other half, and the reason FAQ Q402 matters: pasting into the dashboard to test a
  one-line change is the loop today. `@require file://<working copy>` removes it — Tampermonkey
  holds only the header and the body is read from disk on every page load.
- `@require file://` costs nothing here because there is already exactly one source of truth:
  `selftest.mjs:262` reads the same `.user.js` the browser would. No build, no bundle, no second
  copy to keep in step.
- The same commit left a second mark: the name field widened the panel past the size it had at
  2.1.2. The controls row had to be given `flex-wrap` to keep the Record button from being clipped,
  and the panel grew with it. The pre-name width was the right one, so the layout is fixed here
  rather than deferred — it is the same file and the same version bump.
- **The gate does not cover the userscript at all.** `node tools/socket-capture/selftest.mjs` is in
  no Make target, no CI workflow and no lefthook stage — `Makefile:149-152`. Auto-update makes that
  a real hazard rather than a theoretical one: a push to `main` reaches the browser on its own.

## Technical Details:
- **Userscript** — one toggle button replaces the `Record` / `Stop` pair: `▶` when idle, `■` while
  recording, face driven from the API-reported state inside `render()` and never flipped
  optimistically on click. Only one of the two was ever enabled anyway.
- **Userscript** — layout is `[minutes] [countdown] [toggle]` on one row, the name input full-width
  below it, the API status line last where it is today. `flex-wrap` goes, and the panel's
  `min-width` returns to 210px.
- **Userscript** — the toggle carries a `title` and `aria-label` saying *Start recording* /
  *Stop recording*. A bare glyph is not a name, and it is what the self-test keys on instead of the
  button text.
- **Tooling** — `selftest.mjs` finds the buttons by the literal text `Record` and `Stop`, so the
  toggle moves the self-test with it. What is asserted about the *posts* stays untouched.
- **Userscript** — add `@updateURL` and `@downloadURL` pointing at
  `https://raw.githubusercontent.com/LucasSGomide/baiak-idle-optimizer/main/tools/socket-capture/baiak-socket-capture.user.js`.
  Both are needed: `@updateURL` is what is polled, `@downloadURL` is what is fetched.
- **Userscript** — auto-update only fires on a **higher** `@version`. The tag is the contract, not
  a decoration.
- **Tooling** — a version-bump guard: fail when the staged `.user.js` differs from `HEAD` and its
  `@version` does not. Cheap as a lefthook pre-commit stage beside the existing `oxlint`/`prettier`
  ones in `lefthook.yml`; the miss it prevents is 410ccff.
- **Tooling** — add `node tools/socket-capture/selftest.mjs` to `check-fast`. It needs no Docker,
  no database and no network, and it already asserts the recorder only posts inside a window.
- **Docs** — rewrite `README.md` step 2 as two installs, and say which is which: **track `main`**
  (install once from the raw URL, updates arrive on their own) for the hunting machine, and
  **local** (`@require file://` + *Allow access to file URLs*) for editing. One enabled at a time —
  two copies of the same `@match` both run.
- **Docs** — record why the other Q402 routes were not taken: TamperDAV is a WebDAV daemon to keep
  running for one file, and the Tampermonkey Editors extension moves editing to vscode.dev when the
  file is already open in the repo.
- **Docs** — the `@require` path is absolute and per-machine, so it is a README instruction, never
  a committed header line.

### Technical References:
- `tools/socket-capture/baiak-socket-capture.user.js:1-13` — the metadata block the new tags join.
- `tools/socket-capture/README.md:55-68` — the paste steps and the "already have an older copy" note.
- `tools/socket-capture/selftest.mjs:262` — the same file the browser loads, run in a VM.
- `Makefile:149-152` — `check-fast` and `check`, neither of which touches the userscript.
- `lefthook.yml` — where the version-bump guard goes.
- Commits 410ccff and e1f7bf6 — the behaviour change and the version bump that should have been one.

## As built
- **The guard has to refuse a *lowered* version too, not just an unchanged one.** The plan said
  "fail when the file differs and `@version` does not", but Tampermonkey only fetches a *higher*
  tag — moving it down is the same silent failure. `version-guard.sh` compares with `sort -V`.
- **The guard reads the staged blob (`git show :file`), not the working tree.** What is being
  committed is what gets pushed and served, so a fix left unstaged must not satisfy it.
- **It refuses only, deliberately — no `stage_fixed`.** Which version to move to is a judgement
  (a patch fix or a new control), and guessing it would ship a wrong contract silently, which is the
  failure the guard exists to prevent.
- **The self-test now keys on `aria-label`, not on button text.** It found the controls by the
  literal strings `Record` and `Stop`; a bare-glyph toggle left nothing to match, and keying on `▶`
  would have been testing the decoration. `FakeElement` grew a `setAttribute` and an `attributes`
  map for it — the accessible name the roadmap asked for is what the test presses.
- **Both installs were verified by hand:** a clean Chrome profile on the raw URL ends with the panel
  live and posting, and on the editing machine an edit to the working copy is live after a reload
  with nothing pasted into the dashboard.

## Blockers:
- Auto-update tracks `main`, so a push reaches the browser mid-hunt with no review step. **Decided
  and wired:** `main`, because tag-tracking needs a release step nobody has today. The selftest in
  `check-fast` is what makes that safe; if the guard slips, so does the recorder.
- A script auto-updated ahead of the local API sends fields that API does not know.
  `ValidationPipe({ whitelist: true })` in `main.ts` strips them silently, so the failure is a
  missing value rather than an error — the same silent shape this item exists to remove.
- `@require file://` needs *Allow access to file URLs* enabled on the extension, and Chrome refuses
  it for scripts installed **from a URL**. The local copy therefore has to be a separate,
  hand-created entry — it cannot be the auto-updating one with a `@require` added.
