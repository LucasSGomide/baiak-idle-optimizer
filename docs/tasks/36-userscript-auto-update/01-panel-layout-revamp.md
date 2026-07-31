# 01 — Panel layout revamp and a single record/stop toggle

**Roadmap:** [36](../../roadmap/36-userscript-auto-update.md) · **Scope:** tooling · **Depends on:** —

## Context
- The name field shipped in 2.2.0 widened the panel. `Record`, `Stop`, the minutes input and a
  150px name input do not fit one row, so the controls row was given `flex-wrap` and the panel grew
  past the width it had before the field existed. The pre-name width was the right one.
- Two buttons where only one is ever enabled is the waste. `render()` already toggles
  `record.disabled` / `stop.disabled` off the API-reported state — one button whose face swaps
  between `▶` and `■` says the same thing in half the space.
- The countdown is a full line of its own for a value that is at most five characters. Beside the
  minutes input it costs nothing and gives the name field the line it needs.
- **This slice must not change what the panel means.** `render()` shows what the API said, never
  what the script guesses; an unreachable API is displayed but is *not* a recording state. The
  layout changes, the state machine does not.
- `selftest.mjs` drives the widget by finding buttons by their literal text `Record` and `Stop`
  (`selftest.mjs:297-298`, and again at `:300`, `:306`, `:309`, `:541`). A toggle breaks every one
  of those call sites, so the self-test moves with the UI in the same commit.

## Technical details
- **Userscript** — one `ui.toggle` button replaces `ui.record` / `ui.stop`. Face is `▶` when idle,
  `■` while recording, driven from `window_.recording` inside `render()` — never flipped
  optimistically on click.
- **Userscript** — the toggle calls `startRecording(ui.minutes.value, ui.name.value)` when idle and
  `stopRecording()` when recording. Offline and not recording still disables it, as `record` is
  today.
- **Userscript** — layout: row one is `[minutes] [countdown] [toggle]`, row two is the name input
  at full panel width, then the status line last. Drop `flex-wrap` from the controls row and put
  the panel's `min-width` back to what it was before the name field (210px).
- **Userscript** — the toggle needs an accessible label (`title`, and `aria-label`) saying
  *Start recording* / *Stop recording*; a bare glyph is not a name. This is also what the self-test
  should key on rather than the glyph.
- **Userscript** — keep the `—` placeholder the countdown shows when idle; it is what distinguishes
  "no window" from "a window with no time reported".
- **Tooling** — `selftest.mjs` finds the toggle once and clicks it for both start and stop; the
  existing assertions about *what was posted* (`POST /captures/recording`, `DELETE`, the named and
  unnamed starts) stay exactly as they are.
- **Tooling** — bump `@version` to 2.3.0 in the same commit. A behaviour change with a stale tag is
  the exact miss this roadmap item exists to stop.

## Acceptance criteria
- [x] `(unit)` `selftest.mjs` clicks one toggle to start and the same toggle to stop, and both the
      `POST /captures/recording` and the `DELETE /captures/recording` assertions still pass
- [x] `(unit)` the toggle reads `▶` while idle and `■` after a poll reports `recording: true`
- [x] `(unit)` a poll reporting `recording: false` returns the toggle to `▶` with no click
- [x] `(unit)` a failed poll during a window leaves the toggle showing `■` and the status line
      still reading `recording · API unreachable, holding N`
- [x] `(unit)` the toggle is disabled when the API is offline and nothing is recording
- [x] `(unit)` the countdown node still renders the API-reported `10:00` and renders `—` when idle
- [x] `(unit)` the panel's style carries `min-width:210px` and the controls row carries no
      `flex-wrap`
- [x] `(unit)` the name input is mounted after the controls row, not inside it
- [x] `(unit)` starting with the name field populated still posts that `name`, and starting with it
      blank still posts a start without one

## References
- `tools/socket-capture/baiak-socket-capture.user.js:625-750` — `ui`, the CSS constants,
  `mountWidget()` and `render()`.
- `tools/socket-capture/selftest.mjs:297-311`, `:434`, `:526-527`, `:541-552` — every assertion
  that touches the buttons, the countdown or the status line.
- `tools/socket-capture/README.md` — the version table in the "already have an older copy" note
  needs the new version once this lands.

## Implement with
Plain edit — no scaffolding skill applies. Verify with `node tools/socket-capture/selftest.mjs`.
