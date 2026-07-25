# 12 — Boss run support

## Context
- There are two kinds of boss and the repo only has data for one. Stage bosses close a hunt run and
  appear in every capture; standalone boss runs are a separate, harder mode with no capture at all.
  On top of that, measured boss HP does not match the extracted multipliers, so even the stage boss
  is not modelled correctly today. This feature closes both gaps — a data-collection task first, a
  planner context second.

## Technical Details:
- **Back-end** — resolve boss stat derivation: measured effective HP is ~9.45× the base monster,
  which no combination of `monster 200%`, `boss 150%` or `stageBoss 300%` produces.
- **Back-end** — confirm the naming rule for bosses on hunts without a `bossKey`; `glooth-cave`
  declares none yet spawns `Glooth Bandit Boss`.
- **Back-end** — capture a standalone boss run with the userscript and load it through doc 04; the
  `autobossstate` frame already carries `{until, list, running, pos, kills, deaths}`.
- **Back-end** — call `boss.activeFor` (token-gated) for boss timers and availability.
- **Back-end** — `monster_variant(monster_id, variant, hp_mult, atk_mult, def_mult, exp_mult,
  source)` so a boss is a derived row with its provenance, not a hardcoded factor.
- **Database** — `boss_run` capture kind, distinct from a hunt capture; waves may not apply, so the
  segment model needs a boss-phase equivalent.
- **Database** — extend `capture.kind` to `hunt | boss_run | arena`.
- **Front-end** — Boss Run Planner surface composing docs 07, 08, 09 and 10 with
  `context.kind = boss_run`.
- **Dependencies** — none beyond docs 04 and 06.
- **Seeders** — `monster_variant` rows once the multipliers are confirmed.

### Technical References:
- Measured, capture 1: `Glooth Bandit Boss` 51 kills, 1,253,433 damage → ~24,577 effective HP
  against a base `glooth_bandit` HP of 2,600.
- Calibration from the same capture: regular monsters show ~10–13% overkill inflation
  (Glooth Brigand ~5,450 measured vs 4,800 computed), so the boss figure corrects to roughly 8.3×
  base — still unexplained.
- `adminConfig.monsterMult`: `monster {hp 200, atk 200, def 150, exp 100}`,
  `boss {hp 150, atk 200, def 300, exp 100}`, `stageBoss {hp 300, atk 200, def 300, exp 200}`.
- Stage bosses are wave 10 of 10, flagged in the `log` frame as `boss: " (BOSS)"`.
- Boss waves are 15.7% of all combat events in a hunt capture — already loaded, just not modelled.
- `autobossstate` and `boss.activeFor` are the two boss-mode data sources; the latter is in the
  Postman collection under `02 — Boss & arena`.
- Bosses have no bestiary entry (`brokul` is the documented example), so resistances may need to
  come from the bosstiary panel or be inferred from capture data.
- Standalone bosses are harder than stage bosses — treat them as separate contexts, not a tier of
  the same thing.

## Blockers:
- **No standalone boss run has been captured.** Nothing in this feature's second half can start
  until one exists.
- Boss HP/def scaling is unexplained; every boss number stays bracketed until it is resolved.
- Whether boss resistances differ from the base monster is unverified.
- `boss.activeFor` requires a token and has never been called.
- Doc 04 must land first so a boss capture has somewhere to go.

## Estimate Value:
- 6
