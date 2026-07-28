# 03 — fromHunt builder: spawn-weighted averaging and encounter cadence

**Roadmap:** [06](../../roadmap/06-target-context.md) · **Scope:** back-end · **Depends on:** 02

## Context
- A hunt is the target every planner is used against most: a pool of monsters, not one.
- The cadence fields (`maxAlive`, `spawnMs`) are what turn a context into a rate — without them a
  planner can rank damage but not xp/h or gold/h.

## Technical details
- **Back-end** — builder `fromHunt(huntId, level)` averages the hunt's monsters weighted by spawn
  share.
- **Back-end** — `hunt.monsters` lists the spawn pool; `maxAlive` and `spawnMs` set the encounter
  cadence and cap kills per hour, and both land on the context as monster count and spawn cadence.
- **Back-end** — `hunt_monster.weight` is nullable and only one hunt carries explicit weights today;
  a null weight means uniform spawn share across the pool, and a mixed pool must not silently drop
  the unweighted entries.
- **Back-end** — averaging is per element for the resistance profile and the incoming damage mix,
  and weighted for effective HP and fight duration. Each averaging assumption is stated inline, per
  ground rule 4.
- **Back-end** — `level` carries into the character constraints; it does not scale monster stats.
- **Back-end** — 42 of 60 hunts declare a `bossKey`; `glooth-cave` does not, yet still spawns
  `Glooth Bandit Boss`. A hunt with no `boss_monster_id` yields a `hunt` context with no stage boss
  rather than a guess — the derivation rule for unnamed bosses is unconfirmed (doc 12).
- **Back-end** — the builder is a use case and never imports the `fromMonster` use case (gotcha #4,
  non-negotiable 2); shared per-monster derivation lives in the domain value object from task 01.
- **Database** — none; contexts are derived from reference data, not stored.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` a hunt whose pool spawns uniformly produces a resistance profile and effective HP
      that are the plain mean of its monsters
- [x] `(unit)` explicit `hunt_monster.weight` values shift the average proportionally, and a pool
      mixing weighted and null entries includes every monster
- [x] `(unit)` `maxAlive` and `spawnMs` land on the context as monster count and spawn cadence, and
      cap the kills per hour a planner can assume
- [x] `(unit)` a hunt with no `boss_monster_id` yields a context with no stage boss instead of a
      derived one
- [x] `(unit)` an unknown hunt id raises `NotFoundException` from `@nestjs/common`
      (non-negotiable 5)
- [x] `(integration)` the DAO returns a hunt with its ordered monster pool, weights, `maxAlive` and
      `spawnMs` against a real Postgres
- [x] `(unit)` a hunt context's effective HP is validated against the measured effective HP of a
      capture of that hunt, and the assumption behind the comparison is stated in the test

## References
- `hunt.monsters` lists the spawn pool; `maxAlive` and `spawnMs` set the encounter cadence and cap
  kills per hour.
- 42 of 60 hunts declare a `bossKey`; `glooth-cave` does not, yet still spawns `Glooth Bandit Boss`
  — the derivation rule for unnamed bosses is unconfirmed (doc 12).
- Measured effective HP from captures is the ground truth to validate any computed context against.
- Objective functions must state their assumptions inline, per ground rule 4.
- `config/database/schemas/hunt.schema.ts` — `hunt`, `hunt_monster` (`position` preserves source
  order, `weight` is nullable, `boss_monster_id` is nullable by design).
- [docs/gotchas.md](../../gotchas.md) #4 (no use case imports another).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
