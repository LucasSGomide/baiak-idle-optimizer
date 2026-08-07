# 04 — Re-load captures 68–71 and write the boss-run knowledge base

**Roadmap:** [50](../../roadmap/50-load-wave-less-boss-captures.md) · **Scope:** docs · **Depends on:** 03

## Context
- Tasks 01–03 make the recovery possible; this task performs it. Until it runs, the four boss runs
  are still in the database with their combat discarded, and roadmap 49's boss measurement still
  cannot be run.
- This is the operational half, so its criteria are `(manual)` by nature — the checks are "the
  numbers in the database now match the numbers on disk", against real files that are gitignored and
  cannot be fixtures.
- Take a `make db-dump` before running anything here. A re-load rewrites derived rows, which is
  exactly the case CLAUDE.md names.

## Technical details
- **Back-end** — run `capture:reload` once per capture, ids 68, 69, 70 and 71, one at a time. Never
  a folder pass; `.captures/` still holds files whose capture was deleted.
- **Docs** — `docs/knowledge-base/` gains one file per loaded boss run, as hunt captures already do.
  Four files: Rupture, Solid Frozen Horror, Vladrukh, Ratmiral Blackwhiskers.
- **Docs** — each note records the boss, the party build in play, the segment the synthetic phase
  bounds, and the resulting rates. Note explicitly where the segment came from — boss-session frame
  or first/last combat entry — since a rate is only as good as its denominator.
- **Docs** — capture 71's note must record that the file holds 664 Cobra entries alongside 1,376
  Ratmiral ones and that both are inside one synthetic phase, so its rates are diluted. That is the
  open modelling question roadmap 12 inherits.
- **Docs** — the labels are correct: the boss named in each capture's name is the foe the raw file
  records. The note takes the boss from the capture name without re-deriving it.
- **Docs** — the expected counts to check against, measured 2026-08-06:

  | capture | entries on disk | `fx.atk` on disk |
  |---|---|---|
  | 68 Rupture | 2,423 | 717 |
  | 69 Solid Frozen Horror | 573 | 241 |
  | 70 Vladrukh | 2,029 | 706 |
  | 71 Ratmiral Blackwhiskers | 3,761 | 869 |

## Acceptance criteria
- [ ] `(manual)` a `make db-dump` exists in `.dumps/` taken before the first re-load
- [ ] `(manual)` all four captures re-load with `kind = 'boss_run'`, `hunt_id = null` and
      `noWave: 0` reported
- [ ] `(manual)` `combat_event` and `attack_tick` counts per capture match the on-disk table above
- [ ] `(manual)` each capture's `name` and both snapshot links are unchanged from before the re-load
- [ ] `(manual)` `docs/knowledge-base/` holds one note per boss run, each naming the segment source
- [ ] `(manual)` roadmap 12's first blocker is struck through, citing this item

## References
- `CLAUDE.md`, *The local database holds irreplaceable data* — `make db-dump` before anything that
  rewrites data; `make db-reset` and `make db-restore` are never an agent's call.
- `docs/roadmap/12-boss-run-support.md:58` — the blocker this discharges.
- `docs/roadmap/49-*` — the boss measurement this unblocks.
- `docs/knowledge-base/` — the existing hunt capture notes, whose shape these four follow.

## Implement with
Hand-run; no scaffolding skill applies.
