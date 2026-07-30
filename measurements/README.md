# Measurements

The human-readable record of what was actually measured, and when. One markdown file per reported
capture, named `{date}-{hunt}[-{label}].md` from the capture itself rather than from the day it was
rendered.

Rendered from a capture the loader already ingested. The command that wrote them went with the
Python sink (roadmap 19); the renderer is still here, and roadmap 20 puts it behind a screen.
**Files here are appended to, never rewritten:** a name collision (same hunt, same day) is an error,
and the fix is a label saying what was different about the run — not an overwrite. That is the whole
value of the folder; a record you can silently replace is not a record.

The same numbers are on screen at `/captures/:id` in the app, and two captures can be compared at
`/captures/compare`. This folder exists for the ones worth keeping in git next to the build docs
that cite them.

## Reading them

- **Damage is damage inflicted, not damage-to-kill.** The measured baseline overkills by ~13%
  (Glooth Brigand takes ~5,450 against an effective 4,800), so a damage total overstates lethality.
- **Boss and trash are reported separately.** Boss waves are 15.7% of all combat events; the `all`
  segment exists, but comparing two runs on it hides a different boss/trash mix.
- **Crit rate is disputed.** The game's bonuses panel disagrees with the measured rate. Every crit
  figure is what was measured, unadjusted, and carries the caveat.
- **Per-hour rates use time spent in waves**, not wall clock, so idle time between waves does not
  deflate them.
- A capture flagged heterogeneous spans a build change. Its numbers are not one configuration.
