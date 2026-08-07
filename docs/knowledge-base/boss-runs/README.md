# Standalone boss runs

One note per recorded boss run — a boss fought outside the wave loop, which is what `capture.kind =
'boss_run'` means. Four exist, all from 2026-08-02, all with the same party.

They are here rather than beside the hunt records because a boss run has **no hunt** and no wave
mix, so none of the hunt-report conventions in [../README.md](../README.md) apply to it in the usual
way. What does still apply:

- **Damage is damage inflicted, not damage-to-kill.** A total overstates lethality.
- **Crit rate is what was measured, unadjusted**, and the game's bonuses panel disagrees with it.

Two things are specific to these four:

- **The segment is the fight, not the file.** Each run's numbers cover the synthetic phase the
  loader cuts — the first frame of the recording to the boss-kill `notify` frame. Every note states
  that outright, because a rate is only as good as its denominator, and the `autobossstate` frame
  that would have stated the session's own bounds is in none of these files at userscript 1.3.0.
- **Every one of these numbers was unreadable until 2026-08-06.** A boss run announces no wave, and
  combat that matched no wave was dropped: captures 68 and 70 had loaded as literally zero events.
  Roadmap 50 gave the fight a phase to hang off, and `capture:reload` re-derived all four from the
  files in `.captures/`.
