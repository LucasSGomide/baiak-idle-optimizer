# 02 — Auto-update tags, the version-bump guard, and the self-test in the gate

**Roadmap:** [36](../../roadmap/36-userscript-auto-update.md) · **Scope:** tooling · **Depends on:** —

## Context
- The script carries no `@updateURL`, so Tampermonkey keeps whatever was last pasted forever and
  nothing ever tells the operator they are behind. A stale script fails *silently* — the panel
  simply lacks the control and the capture lands unnamed.
- The repo is public (`github.com/LucasSGomide/baiak-idle-optimizer`), so the tags can point at the
  raw file on `main` with no token and no release step.
- Auto-update only fires on a **higher** `@version`. The tag is the contract, not a decoration —
  and 410ccff proves it is forgettable: the name field shipped with `@version` still at 2.1.2, and
  a session was spent recording against a stale copy before e1f7bf6 bumped it.
- **The gate does not cover the userscript at all.** `node tools/socket-capture/selftest.mjs` is in
  no Make target, no CI workflow and no lefthook stage (`Makefile:149-152`). Auto-update turns that
  from theoretical into a hazard: a push to `main` reaches the browser on its own, with no review
  step between. The self-test in `check-fast` is what makes tracking `main` acceptable.

## Technical details
- **Userscript** — add `@updateURL` and `@downloadURL` to the metadata block, both pointing at
  `https://raw.githubusercontent.com/LucasSGomide/baiak-idle-optimizer/main/tools/socket-capture/baiak-socket-capture.user.js`.
  Both are needed: `@updateURL` is what is polled, `@downloadURL` is what is fetched.
- **Userscript** — auto-update only fires on a **higher** `@version`. The tag is the contract, not
  a decoration.
- **Userscript** — tracking `main` means a push reaches the browser mid-hunt with no review step.
  The alternative is tracking a tag, which needs a release step nobody has today — **decide before
  wiring the URL**, not after.
- **Tooling** — a version-bump guard: fail when the staged `.user.js` differs from `HEAD` and its
  `@version` line does not. Cheap as a lefthook `pre-commit` job beside the existing
  `oxlint`/`prettier` ones; it must not `stage_fixed`, it only refuses.
- **Tooling** — the guard compares against `HEAD`, not the working tree, so `git show
  HEAD:tools/socket-capture/baiak-socket-capture.user.js` is the reference side. It must pass
  cleanly when the file is untouched and when the file is new.
- **Tooling** — add `node tools/socket-capture/selftest.mjs` to `check-fast` as its own Make target.
  It needs no Docker, no database and no network.
- **Docs** — `@require file://` is deliberately *not* a header line here; it is per-machine and
  belongs in the README (task 03).

## Acceptance criteria
- [ ] `(unit)` `selftest.mjs` asserts the metadata block carries both `@updateURL` and
      `@downloadURL` and that both resolve to the raw `main` URL of this file
- [ ] `(unit)` `selftest.mjs` asserts `@version` parses as three numeric segments
- [ ] `(integration)` the lefthook guard fails a commit that stages a changed `.user.js` with an
      unchanged `@version`
- [ ] `(integration)` the guard passes a commit that stages a changed `.user.js` with a raised
      `@version`
- [ ] `(integration)` the guard passes a commit that stages no `.user.js` at all
- [ ] `(integration)` the guard passes a commit that adds a `.user.js` not present in `HEAD`
- [ ] `(integration)` `make check-fast` exits non-zero when `selftest.mjs` exits non-zero

## References
- `tools/socket-capture/baiak-socket-capture.user.js:1-13` — the metadata block the new tags join.
- `tools/socket-capture/selftest.mjs:262` — the same file the browser loads, run in a VM; the header
  assertions read it from there.
- `Makefile:149-152` — `check-fast` and `check`, neither of which touches the userscript today.
- `lefthook.yml` — `pre-commit.jobs`, where the guard goes; note `piped: true`.
- Commits 410ccff and e1f7bf6 — the behaviour change and the version bump that should have been one.
- Roadmap 36 blocker: a script auto-updated ahead of the local API sends fields that API does not
  know, and `ValidationPipe({ whitelist: true })` in `main.ts` strips them silently.

## Implement with
Plain edit — no scaffolding skill applies. Verify with `make check-fast`.
