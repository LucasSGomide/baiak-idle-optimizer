# 03 — Allocation stat vector

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** 01

## Context
- A planner that reports "you spent 340 points" answers nothing. What a build is worth is the stat
  vector it produces, and the only way to judge that against reality is to emit it in the **same
  shape a character snapshot uses** — then a hypothetical build sits next to a measured run with no
  translation.
- Two talent effects are shorthand that has to be expanded, not stored as written: `absorb_all` and
  `dmg_all` mean the value applies to all seven elements. Leaving them unexpanded makes every
  downstream comparison wrong in a way that looks plausible.
- Small nodes accumulate per rank; notables apply once. That is the same split as the cost model but
  a different summation, so it belongs here rather than in sibling 01.

## Technical details
- **Back-end** — the planner emits the **same stat vector shape** as a character snapshot (doc 03),
  so a hypothetical build is directly comparable to measured runs.
- **Back-end** — `per_rank` effects are summed by rank for smalls; notables apply once at rank 1.
- **Back-end** — `absorb_all` / `dmg_all` in `per_rank` mean the value applies to all seven elements
  and expand across exactly the `Element` enum members.
- **Database** — `talent_node_effect` from doc 02, already seeded. No migration.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` a small node's `per_rank` effect is multiplied by its rank; a notable's applies once
      regardless of rank
- [x] `(unit)` `absorb_all` expands to all seven `Element` members at the same value
- [x] `(unit)` `dmg_all` expands to all seven `Element` members at the same value
- [x] `(unit)` two nodes contributing the same stat sum into one entry rather than overwriting
- [x] `(unit)` the emitted vector uses the character snapshot's stat vector shape (doc 03), asserted
      against a snapshot fixture
- [x] `(unit)` an empty allocation emits a zero-valued vector, not an empty object
- [x] `(unit)` the domain imports no Drizzle schema (gotcha #3)

## References
- `.claude/skills/tibia-idle-build/scripts/buildcode.py` — `totals()` is the reference summation.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — `per_rank` effects, `notable` vs `small`,
  `absorb_all` / `dmg_all` meaning all seven elements.
- `packages/api/src/domain/value-object/element.enum.ts` — the seven elements the shorthand expands
  across; its doc comment already names this expansion.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts` — the stat vector shape to
  match, from doc 03.
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
