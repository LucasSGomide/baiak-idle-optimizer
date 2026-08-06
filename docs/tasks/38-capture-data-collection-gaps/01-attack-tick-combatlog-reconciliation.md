# 01 — Gap A: reconcile `attack_tick` against `combatlog` damage

**Roadmap:** [38](../../roadmap/38-capture-data-collection-gaps.md) · **Scope:** back-end · **Depends on:** —

## Context

- `p_rapid` 10 → 1 gives **+12.8% attack rate** (measured on `attack_tick.interval_ms`, essentially
  zero variance) and **0% damage**. That is roadmap 32's largest open question and `attackSpeedPct`
  cannot be weighted until it is understood.
- Four explanations fit the numbers: the extra attacks miss, they are capped, they land outside the
  recorded window, or they are recorded as something other than a `dealt` combat event. The last one
  makes this a **reporting** gap rather than a game mechanic, and it is checkable against captures
  already loaded — no new runs, no userscript change.
- This slice is the check, not the fix. Its deliverable is a reconciliation the repo can re-run plus
  the finding written into `docs/knowledge-base/stat-weights.md`. Correcting the seeded weight is
  task 02, and it only exists if the answer here says the attacks are real.
- The roadmap is explicit that back-end comes first: propose recording something new only after this
  is exhausted.

## Technical details

- **Back-end** — a read-only DAO over `attack_tick` and `combat_event`: per wave and character, the
  count of `attack_tick` rows against the count of `dealt` combat events in the same window, plus
  the two rates. `attack_tick` carries `character_id`, `interval_ms` (double precision) and `at`;
  `combat_event` carries `kind`, `character_id`, `amount`, `crit` and `at` — a "matching" line is a
  `dealt` event by the same character within one tick interval of the tick.
- **Back-end** — split the counts by A/B arm so the `p_rapid` 10 and `p_rapid` 1 sides are directly
  comparable. If the tick-to-`dealt` ratio holds across arms, the attacks are being recorded and the
  damage really is flat; if it drops on the fast arm, the extra attacks exist and are unreported.
- **Back-end** — repositories speak domain objects; a bespoke cross-table count shape is a **DAO**,
  read-only (non-negotiable #7). No `console.*` — construct `new Logger(X.name)` and pass structured
  context (non-negotiable #6).
- **Userscript** — read-only, as always. If a recording change does turn out to be needed, it is
  keeping more of what arrives, never sending a message to the game.
- **Back-end** — anything this concludes must be recorded must survive the existing capture pipeline
  unchanged: a new frame subtype that `capture-frame.mapper.ts` does not know is skipped, never a
  load failure. That property already exists (`parseCombatlog` returns `[]` on an unrecognised `k`)
  and must be kept. Versioning too — `userscriptVersion` already infers a capture's userscript
  generation from which fx subtypes appear, and anything added extends that inference rather than
  replacing it, or every capture recorded before this item becomes unreadable.
- **Database** — no schema change. Both tables already carry everything this needs.
- **Docs** — the finding lands in `docs/knowledge-base/stat-weights.md` §4, next to the measurement
  that raised it, stating which of the four explanations the data supports and which it rules out.

## Acceptance criteria

- [x] `(integration)` the DAO returns, per character and wave, the `attack_tick` count and the count
      of `dealt` combat events matched to a tick within one interval
- [x] `(integration)` a `dealt` event outside every tick's interval is reported as unmatched rather
      than dropped from the totals
- [x] `(integration)` ticks for a character with no combat events at all yield a zero matched count,
      not an empty row
- [x] `(integration)` the reconciliation groups by capture so the two `p_rapid` arms come back as
      separate rows
- [x] `(unit)` the DAO exposes read methods only — no `save`/`upsert` surface
- [x] `(manual)` `docs/knowledge-base/stat-weights.md` §4 records the ratio measured on the loaded
      `p_rapid` captures and which explanation it supports

## References

- `docs/knowledge-base/stat-weights.md` — the six experiments, §4 for gap A.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `attack_tick` (`fx.atk`, the
  measured auto-attack interval) and `combat_event` (`kind`, `crit`, `amount`).
- `packages/api/src/infrastructure/dao/segment-damage.drizzle.dao.ts` — the closest existing DAO
  shape to copy.
- `docs/roadmap/35-party-wipes-and-death-history.md` — the death signal was split out of item 38 and
  is owned end to end by 35. It is not in scope here even though it reads the same tables.
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.

## Implement with

`/api-feature`
