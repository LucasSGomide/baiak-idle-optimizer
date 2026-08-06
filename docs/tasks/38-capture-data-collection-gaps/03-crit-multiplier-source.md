# 03 — Gap B: find the source of the crit multiplier spread

**Roadmap:** [38](../../roadmap/38-capture-data-collection-gaps.md) · **Scope:** back-end · **Depends on:** —

## Context

- Measured over all `dealt` events with `crit` set, crit damage against the same character's non-crit
  mean:

  | | multiplier | crit hits |
  |---|---|---|
  | paladin physical | **2.46×** | 1,001 |
  | paladin holy | **1.96×** | 766 |
  | druid ice | 1.64× | 175 |
  | druid earth | 1.54× | 33 |
  | druid death | 1.54× | 42 |

- No snapshot carries a `critDmg` stat for either character, so nothing in the recorded state accounts
  for a paladin critting 1.5× harder than a druid, or for physical critting harder than holy **on one
  character with one weapon**.
- It is load-bearing: 32's `critChance` calibration is *derived*, not measured as damage — a crit rate
  measured as a binomial proportion, multiplied by the paladin's 2.46× physical multiplier. An
  unexplained 1.5× spread propagates straight into that weight.
- Three candidates, in order of cheapness: the snapshot flattening is dropping a key that the raw
  payload carries; the multiplier is weapon-derived; the multiplier is element-derived. The first is
  answerable from data already loaded, which is why this is an investigation and not a recording
  change.
- Independent of tasks 01 and 02 — different signal, different tables, no shared code.

## Technical details

- **Back-end first, not userscript.** Check whether the snapshot flattening drops a crit-damage key
  before proposing to record anything new. `critDmg` already exists as an effect key elsewhere
  (imbuement mapper, item attributes, objective weighting), so the name is not the obstacle.
- **Back-end** — recompute the multiplier per character **and** per element from `combat_event`:
  mean `amount` where `crit` is true against mean `amount` where it is false, grouped by
  `character_id` and `element`. That is the number the table above reports and it must be
  reproducible from the repo, not from a one-off query.
- **Back-end** — cross the recomputed multipliers against the snapshot's stats
  (`character_snapshot` + its stat rows) and against equipped items' effect keys, to see whether any
  recorded value tracks the 1.54×–2.46× spread.
- **Back-end** — bespoke cross-table read shapes are a **DAO**, read-only (non-negotiable #7);
  domain objects never import Drizzle schemas (gotcha #3). No `console.*` — `new Logger(X.name)`
  with structured context (non-negotiable #6).
- **Userscript** — read-only, as always. If a recording change does turn out to be needed, it is
  keeping more of what arrives, never sending a message to the game — and it must survive the
  existing capture pipeline unchanged (an unknown frame subtype is skipped, never a load failure)
  and extend `userscriptVersion`'s inference rather than replace it.
- **Database** — likely no schema at all. If a dropped key turns out to be the answer, the fix is in
  the flattening, not a new table.
- **Docs** — the deliverable is a correction to `docs/knowledge-base/stat-weights.md`'s crit
  multiplier table plus, if a source is found, a corrected `critChance` weight in
  `stat-calibration.seeder.ts` with its doc comment updated to stop citing gap B as open.

## Acceptance criteria

- [x] `(integration)` the DAO returns crit and non-crit mean `amount` grouped by character and
      element over `dealt` events
- [x] `(integration)` a character/element pair with no crit hits returns a null multiplier rather
      than dividing by zero
- [x] `(integration)` the recomputed paladin physical multiplier reproduces the 2.46× the seeder's
      `critChance` derivation already relies on
- [x] `(unit)` the DAO exposes read methods only — no `save`/`upsert` surface
- [x] `(unit)` the snapshot stat flattening is exercised over a raw payload carrying every
      crit-related key the game sends, asserting which survive into stat rows and which are dropped
- [x] `(manual)` `docs/knowledge-base/stat-weights.md`'s crit multiplier table states what does or
      does not explain the 1.54×–2.46× spread, and `stat-calibration.seeder.ts`'s `critChance`
      comment is corrected if a source was found

## References

- `docs/knowledge-base/stat-weights.md` — the crit multiplier table for gap B.
- `packages/api/src/config/database/seeders/stat-calibration.seeder.ts` — §2, whose `critChance`
  derivation reads 2.46× off the paladin's physical hits and names this gap as open.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `combat_event` (`crit`, `element`,
  `amount`, `kind`).
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts` — the stat-key flattening
  (`Crit Chance` → `critChance`), the place a dropped key would be dropped.
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.

## Implement with

`/api-feature`
