# 01 — Filter presets

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** back-end · **Depends on:** —

## Context

- A score is meaningless without a weight map to score against. `objective-weighting.vo.ts` has
  exactly five weight maps — the `PlannerObjective` values — and they are deliberately generic:
  `dps` weights every offensive stat, so a Knight's physical build and a Sorcerer's fire build rank
  identically under it.
- What the screen asks is "given what *I* care about", so the filter has to be finer than `dps`:
  Knight physical / tank / sustain / crit, Paladin holy / physical / crit / attack speed /
  survivability / farming, and so on.
- **Adding a filter must never touch `packages/web`.** That is what makes these seeded reference
  data rather than a constant, and it is the whole reason this is its own slice: it ships and is
  useful before anything scores a node.
- The five `PlannerObjective` values stay available to every vocation — a preset narrows, it does
  not replace.

## Technical details

- **Back-end** — filters are **seeded vocation presets**, each a named weight map over stat keys:
  Knight physical / tank / sustain / crit · Paladin holy / physical / crit / attack speed /
  survivability / farming · Sorcerer fire / energy / death / spell power / mana sustain · Druid
  earth / ice / spell power / healing / farming · Monk physical / holy / crit / tank / avoidance.
  The five existing `PlannerObjective` values stay available to every vocation. Adding a filter must
  never touch `packages/web`.
- **Back-end** — a preset resolves to a weight map that composes with `weightFor` rather than
  bypassing it: the preset says *which stats count and how much relative to each other*, and
  `weightFor`'s measured calibration and resistance scaling still apply on top. A preset must not
  become a second, uncalibrated copy of `FLAT_WEIGHTS`.
- **Back-end** — every preset carries the `PlannerObjective` it inherits its shape from, so a
  defensive preset scales element absorb by the incoming damage mix and an offensive one scales
  element damage by resistance, exactly as today.
- **Database** — a preset table keyed on `(vocation, key)` with `vocation` nullable — null meaning
  "available to every vocation", which is how the five objectives are expressed — plus a child
  weight table or a JSON weight map. Nullable `vocation` in a unique key needs `NULLS NOT DISTINCT`,
  as `capture_stat` and `stat_calibration` already use.
- **Seeders** — the filter presets, seeded as reference data, idempotent and diffable.

## Acceptance criteria

- [ ] `(integration)` the seeder is idempotent — running it twice leaves the same rows and no
      duplicates, including for a preset with a null vocation
- [ ] `(integration)` every one of the five vocations resolves at least one vocation-specific preset,
      and all five `PlannerObjective` values resolve for every vocation
- [ ] `(unit)` the domain preset is built from rows by a mapper that does not import the Drizzle
      schema (non-negotiable 1, gotcha #3)
- [ ] `(unit)` a stat key absent from a preset's weight map scores zero under that preset
- [ ] `(unit)` an offensive element stat under a preset is still scaled by the target's resistance,
      and a defensive one by the incoming damage mix — the preset changes the flat term only
- [ ] `(unit)` a measured calibration still governs a stat key the preset also names — the preset
      sets relative emphasis, it does not overwrite `stat_calibration`
- [ ] `(unit)` a preset with an empty weight map, or a duplicate `(vocation, key)`, is refused at
      construction
- [ ] `(integration)` listing presets for a vocation returns that vocation's presets plus the
      null-vocation ones, and never another vocation's

## References

- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `FLAT_WEIGHTS` is the constant
  these generalise; `weightFor` at :147 is what a preset feeds rather than replaces, and its doc
  comment states which half of the model is proven.
- `packages/api/src/domain/value-object/planner-objective.enum.ts` — the five values that stay
  available to every vocation.
- `packages/api/src/domain/value-object/stat-calibration.vo.ts` — resolution order for a measured
  weight (`vocation` row → null-vocation row → flat). A preset sits above this, not in place of it.
- `packages/api/src/config/database/seeders/reference/talent-nodes.seeder.ts` and its integration
  test — the reference seeder shape to copy.
- `packages/api/src/config/database/schemas/capture.schema.ts:288` — the `.nullsNotDistinct()`
  pattern for a unique key over a nullable column.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — the 40 distinct effect keys a preset's
  weight map is written against; a weight naming a key no tree emits is dead weight.
- `builds/` — the three hand-written builds; sanity-check a preset's emphasis against them rather
  than trusting it (roadmap 33's second blocker).
- `docs/gotchas.md` #2 — an exposed enum needs a shared explicit `enumName`.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with

`/api-feature`
