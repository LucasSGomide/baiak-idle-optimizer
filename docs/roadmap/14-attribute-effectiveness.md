# 14 — Attribute effectiveness and build tier list

**Depends on:** 03, 04, 05 · **Status:** not-started · **Estimate:** 6

## Context
- The end goal: learn from captured data which stats actually move the outcome for each vocation,
  instead of trusting the game's stated formulas. Every wave is a labelled sample — a stat vector on
  one side, measured DPS, sustain and yield on the other. Fit the relationship, and a tier list
  stops being an opinion and becomes the model's ranking of candidate builds it has never seen
  played.

## Technical Details:
- **Back-end** — feature extraction: one row per `(wave, character)` joining `snapshot_stat` to
  `wave_stat`, with the context (hunt, monster mix, is_boss) and server state as covariates.
- **Back-end** — start descriptive, not predictive: per-stat correlation with damage per second, held
  within a hunt and within a level band so level does not dominate everything.
- **Back-end** — then a regression per vocation with level, hunt and boss flag as controls; report
  coefficients **with confidence intervals**, never a bare number.
- **Back-end** — tier list generation: score candidate allocations from doc 10 with the fitted model
  and rank them; every entry carries the assumptions it was scored under, per ground rule 4.
- **Back-end** — validation: predict a capture the model was not fitted on, and report the error.
- **Database** — `training_sample` as a materialized view over `wave_stat` + `snapshot_stat`;
  `model_run(id, fitted_at, vocation, sample_count, metrics jsonb)` and `model_coefficient` for
  reproducibility.
- **Database** — exclude captures whose `game_snapshot.active_events` contain a modifier, or include
  the event as a covariate; silently mixing them is label contamination.
- **Front-end** — attribute tier list per vocation, with sample counts and error bars, and a build
  ranking driven by the model.
- **Dependencies** — likely Python for the modelling step reading the same Postgres, rather than a
  JS ML stack.
- **Seeders** — none.

### Technical References:
- The confounding problem is real and must be stated: on a single character the stats rise together
  with level, so early coefficients cannot separate "crit chance helped" from "I levelled up".
- Sample volume: ~500 waves per 2h capture, so ~1,000 labelled samples per character per capture —
  the constraint is *variety* of builds, not row count.
- Deliberate variation beats passive collection: capturing the same hunt before and after a single
  changed variable is worth more than ten uncontrolled captures.
- `docs/knowledge-base/builds/rp-183-divine-hybrid-spear-shield.md` — the hand-built marginal ladder and S/A/B/C/D/F
  attribute tier list this feature must reproduce, then improve on.
- The measured 3.19% crit rate disagrees with the bonuses panel — a live example of why fitting from
  data beats trusting stated values.
- Timed events (`adminConfig.events`, e.g. Bonus Skill +25%) shift outcomes without any build change;
  `game_snapshot` on each capture is what makes them detectable.
- Boss and trash waves are different regimes (300% defence) — model them separately or include
  `is_boss` as a control.
- Overkill inflates damage-to-kill by ~10–13%; correct for it before using kills as a denominator.
- Keep the model's output falsifiable: publish predicted vs actual for every new capture.

## Blockers:
- **Data volume and variety.** Two captures of one hunt with one build cannot train anything; this
  ships last regardless of how fast the code is written.
- The crit-rate discrepancy should be resolved first, or crit-related coefficients will be fitting a
  known-wrong input.
- Requires deliberate experiments (change one variable, recapture), which is play time, not
  engineering time.
